import {
	insertEntry,
	MissingEntryError,
	moveEntry,
	shiftEntry,
	trashEntry,
} from "@shared/manuscript-operations";
import { markdownToDoc } from "@shared/markdown";
import { getSchema } from "@tiptap/core";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { editorExtensions } from "@/routes/project/-components/editor/extensions";
import {
	createDocument,
	emptyTrash,
	ManuscriptChangedError,
	ManuscriptFormatError,
	removeMissingDocument,
	renameBook,
	renameManuscriptDocument,
	updateManuscript,
} from "@/routes/project/-hooks/manuscript-files";
import {
	autoSaveDocuments,
	checkExternalChanges,
	closeDocuments,
} from "@/routes/project/-hooks/save-documents";
import { useActiveDocumentStore } from "@/stores/active-document";
import { useOpenDocumentsStore } from "@/stores/open-documents";
import { useProjectTreeStore } from "@/stores/project-tree";

const DIR = "books/b";
const YAML = `${DIR}/manuscript.yaml`;
const MANUSCRIPT = `title: T
story:
  - id: a # Un
  - id: b # Deux
    children:
      - id: c # Trois
trash:
  - id: d # Quatre
    children:
      - id: e # Cinq
`;
const file = (title: string, body = "Texte.\n") =>
	`---\ntitle: ${title}\nx:  [1,  2]\n---\n\n${body}`;

const schema = getSchema(editorExtensions({ placeholder: "" }));
const node = (body: string) => schema.nodeFromJSON(markdownToDoc(body));

let disk: Record<string, string>;
let drafts: Record<string, string>;
/** Chemins dont l'écriture ou la suppression échoue. */
let locked: Set<string>;
const store = () => useOpenDocumentsStore.getState();

/** Une vraie lecture ou écriture prend du temps : d'autres peuvent passer. */
async function access(path: string, isChange = false): Promise<void> {
	await new Promise((resolve) => setTimeout(resolve, 1));
	if (isChange && locked.has(path)) throw new Error("[projectFs:unknown]");
}

beforeEach(() => {
	disk = {
		[YAML]: MANUSCRIPT,
		[`${DIR}/a.md`]: file("Un"),
		[`${DIR}/b.md`]: file("Deux"),
		[`${DIR}/c.md`]: file("Trois"),
		[`${DIR}/d.md`]: file("Quatre"),
		[`${DIR}/e.md`]: file("Cinq"),
	};
	drafts = {};
	locked = new Set();
	vi.spyOn(console, "error").mockImplementation(() => undefined);
	const readFile = async (path: string) => {
		await access(path);
		if (path in disk) return disk[path];
		throw new Error("[projectFs:notFound]");
	};
	const api = {
		projectFs: {
			readFile,
			listDirectory: async (path: string) => {
				if (path !== DIR) throw new Error("[projectFs:notFound]");
				return [];
			},
			writeFile: async (path: string, content: string) => {
				await access(path, true);
				disk[path] = content;
			},
			createFile: async (path: string, content: string) => {
				await access(path, true);
				if (path in disk) throw new Error("[projectFs:alreadyExists]");
				disk[path] = content;
			},
			delete: async (path: string) => {
				await access(path, true);
				if (!(path in disk)) throw new Error("[projectFs:unknown]");
				delete disk[path];
			},
			readTree: async () => ({
				kind: "directory",
				name: "p",
				path: "",
				children: [],
			}),
			writeDraft: async (id: string, content: string) => {
				drafts[id] = content;
			},
			removeDraft: async (id: string) => {
				delete drafts[id];
			},
		},
	};
	vi.stubGlobal("window", Object.assign(new EventTarget(), { api }));
	closeDocuments();
	useActiveDocumentStore.getState().reset();
});

afterEach(() => {
	vi.restoreAllMocks();
});

type Fs = Record<
	"readFile" | "delete" | "createFile" | "removeDraft",
	(path: string, content?: string) => Promise<unknown>
>;

/** Exécute action autour d'un appel de l'API, comme le ferait un autre programme. */
function intercept(
	method: keyof Fs,
	action: (path: string) => void,
	when: "before" | "after" = "before",
): void {
	const fs = window.api.projectFs as unknown as Fs;
	const original = fs[method];
	fs[method] = async (path, content) => {
		if (when === "before") action(path);
		const result = await original(path, content);
		if (when === "after") action(path);
		return result;
	};
}

/** Remplace une fois le contenu de manuscript.yaml. */
function changeOnce(content: string): () => void {
	let isDone = false;
	return () => {
		if (isDone) return;
		isDone = true;
		disk[YAML] = content;
	};
}

function switchProject(): void {
	useProjectTreeStore.getState().reset();
	useActiveDocumentStore.getState().reset();
	closeDocuments();
}

/** Ouvre un document et y tape un texte. */
function edit(id: string, body: string): void {
	const saved = node("Texte.\n");
	store().setDocument(`${DIR}/${id}.md`, {
		doc: node(body),
		saved,
		opened: saved,
	});
}

describe("structure", () => {
	it("enchaîne des actions rapides sans en perdre", async () => {
		await Promise.all([
			updateManuscript("b", (m) => shiftEntry(m, "a", "down")),
			updateManuscript("b", (m) => trashEntry(m, "c")),
			updateManuscript("b", (m) =>
				moveEntry(m, "a", { place: "inside", id: "b" }),
			),
		]);
		expect(disk[YAML]).toBe(`title: T
story:
  - id: b # Deux
    children:
      - id: a # Un
trash:
  - id: d # Quatre
    children:
      - id: e # Cinq
  - id: c # Trois
`);
	});

	it("crée le fichier puis son entrée", async () => {
		const path = await createDocument(
			"b",
			{ title: "Neuf : 1", type: "scene" },
			{ place: "after", id: "a" },
		);
		const id = path.slice(DIR.length + 1, -3);
		expect(id).toMatch(/^[a-z0-9]{8}$/);
		expect(disk[path]).toBe('---\ntitle: "Neuf : 1"\ntype: scene\n---\n');
		expect(disk[YAML]).toContain(`  - id: a # Un\n  - id: ${id} # Neuf : 1\n`);
	});

	it("garde le fichier créé si le manuscrit ne peut pas être écrit", async () => {
		locked.add(YAML);
		const count = Object.keys(disk).length;
		const created = createDocument(
			"b",
			{ title: "N", type: "scene" },
			{ place: "end" },
		);
		await expect(created).rejects.toThrow();
		expect(Object.keys(disk)).toHaveLength(count + 1);
		expect(disk[YAML]).toBe(MANUSCRIPT);
	});

	it.each(["story: [", "story: &l []\ntrash: *l\n"])(
		"n'écrit rien si le manuscrit est refusé : %j",
		async (content) => {
			disk[YAML] = content;
			const before = { ...disk };
			await expect(
				createDocument("b", { title: "N", type: "part" }, { place: "end" }),
			).rejects.toThrow(ManuscriptFormatError);
			await expect(
				updateManuscript("b", (m) => insertEntry(m, "a", { place: "end" })),
			).rejects.toThrow(ManuscriptFormatError);
			expect(disk).toEqual(before);
		},
	);

	it("n'écrit rien si le document n'est plus là", async () => {
		disk[YAML] = "title: T\nstory: []\ntrash: []\n";
		await expect(
			updateManuscript("b", (m) => trashEntry(m, "a")),
		).rejects.toThrow(MissingEntryError);
		expect(disk[YAML]).toBe("title: T\nstory: []\ntrash: []\n");
	});

	const EXTERNAL = MANUSCRIPT.replace("trash:", "  - id: z # Externe\ntrash:");

	it.each<[string, () => Promise<unknown>, string]>([
		[
			"déplacer",
			() => updateManuscript("b", (m) => shiftEntry(m, "a", "down")),
			"  - id: a # Un\n  - id: z",
		],
		[
			"créer",
			() =>
				createDocument("b", { title: "N", type: "scene" }, { place: "end" }),
			"# N\ntrash:",
		],
		[
			"renommer",
			() => renameManuscriptDocument("b", "a", "Neuf"),
			"  - id: a # Neuf\n",
		],
		["retirer", () => removeMissingDocument("b", "m"), "story:\n  - id: a"],
	])(
		"garde un changement extérieur survenu pendant l'opération : %s",
		async (name, operation, expected) => {
			disk[YAML] = MANUSCRIPT.replace("story:\n", "story:\n  - id: m\n");
			if (name !== "retirer") disk[YAML] = MANUSCRIPT;
			const external = disk[YAML].replace(
				"trash:",
				"  - id: z # Externe\ntrash:",
			);
			const change = changeOnce(external);
			intercept("readFile", (path) => {
				if (path.endsWith("/c.md")) change();
			});
			await operation();
			expect(disk[YAML]).toContain("  - id: z # Externe\n");
			expect(disk[YAML]).toContain(expected);
			expect(disk[YAML]).not.toContain("id: m\n");
		},
	);

	it("ne crée le fichier qu'une fois si le manuscrit change ensuite", async () => {
		const count = Object.keys(disk).length;
		intercept("createFile", changeOnce(EXTERNAL), "after");
		const path = await createDocument(
			"b",
			{ title: "N", type: "scene" },
			{ place: "end" },
		);
		expect(Object.keys(disk)).toHaveLength(count + 1);
		expect(disk[path]).toBeDefined();
		expect(disk[YAML]).toContain("  - id: z # Externe\n");
		expect(disk[YAML]).toContain("# N\n");
	});

	it("abandonne si le manuscrit change sans arrêt", async () => {
		let count = 0;
		intercept("readFile", (path) => {
			if (path.endsWith("/c.md")) disk[YAML] = `${MANUSCRIPT}n: ${++count}\n`;
		});
		await expect(
			updateManuscript("b", (m) => trashEntry(m, "a")),
		).rejects.toThrow(ManuscriptChangedError);
		expect(disk[YAML]).toBe(`${MANUSCRIPT}n: ${count}\n`);
	});

	it("garde le commentaire d'un document à l'en-tête invalide", async () => {
		disk[`${DIR}/a.md`] = "---\ntitle: [\n---\n\nx\n";
		await updateManuscript("b", (m) => shiftEntry(m, "a", "down"));
		expect(disk[YAML]).toContain("id: a # Un\n");
	});

	it("n'écrit pas dans le projet suivant", async () => {
		const operation = updateManuscript("b", (m) => trashEntry(m, "a"));
		useProjectTreeStore.getState().reset();
		await expect(operation).rejects.toThrow();
		expect(disk[YAML]).toBe(MANUSCRIPT);
	});

	it("garde le titre d'un fichier introuvable, et ne retire que lui", async () => {
		delete disk[`${DIR}/b.md`];
		await updateManuscript("b", (m) => shiftEntry(m, "b", "up"));
		expect(disk[YAML]).toContain("story:\n  - id: b # Deux\n");
		await removeMissingDocument("b", "a");
		await removeMissingDocument("b", "b");
		expect(disk[YAML]).toContain(
			"story:\n  - id: c # Trois\n  - id: a # Un\ntrash:\n",
		);
	});
});

describe("renommer", () => {
	it("ne change que le titre, pendant un enregistrement", async () => {
		edit("a", "Tapé.\n");
		const saving = autoSaveDocuments();
		const renaming = renameManuscriptDocument("b", "a", " Le\ndîner ");
		store().setDoc(`${DIR}/a.md`, node("Tapé. Encore.\n"));
		await Promise.all([saving, renaming, checkExternalChanges()]);
		expect(store().conflicts).toEqual({});
		await autoSaveDocuments();
		expect(disk[`${DIR}/a.md`]).toContain("title: Le dîner\n");
		expect(disk[`${DIR}/a.md`]).toContain("\n\nTapé.\nEncore.\n");
		expect(disk[YAML]).toBe(MANUSCRIPT.replace("# Un", "# Le dîner"));
	});

	it("garde le reste du fichier au caractère près", async () => {
		await renameManuscriptDocument("b", "a", "Neuf");
		expect(disk[`${DIR}/a.md`]).toBe(file("Neuf"));
	});

	it("refuse un titre vide", async () => {
		const before = { ...disk };
		await renameManuscriptDocument("b", "a", " \n ");
		expect(disk).toEqual(before);
	});

	it("ne convertit pas un ancien manuscrit", async () => {
		const old = "title: T\nstructuration:\n  - a.md\n";
		disk[YAML] = old;
		await renameManuscriptDocument("b", "a", "Neuf");
		expect(disk[YAML]).toBe(old);
	});
});

describe("vider la corbeille", () => {
	it("supprime les fichiers et ferme leurs documents", async () => {
		edit("d", "Tapé.\n");
		useActiveDocumentStore.getState().setActiveDocument(`${DIR}/d.md`);
		expect(await emptyTrash("b", ["d", "e", "a"])).toEqual({
			failed: [],
			shared: [],
		});
		expect(Object.keys(disk)).toEqual([
			YAML,
			`${DIR}/a.md`,
			`${DIR}/b.md`,
			`${DIR}/c.md`,
		]);
		expect(disk[YAML]).toContain("trash: []\n");
		expect(store().documents).toEqual({});
		expect(useActiveDocumentStore.getState().activeDocument).toBeNull();
	});

	it("garde ce qui n'a pas pu être supprimé, ou n'a pas été montré", async () => {
		locked.add(`${DIR}/e.md`);
		expect(await emptyTrash("b", ["d", "e"])).toEqual({
			failed: ["e"],
			shared: [],
		});
		expect(disk[YAML]).toContain("trash:\n  - id: e # Cinq\n");
		expect(await emptyTrash("b", ["d"])).toEqual({ failed: [], shared: [] });
		expect(disk[`${DIR}/e.md`]).toBeDefined();
	});

	it("garde un document dont le texte est en conflit", async () => {
		edit("d", "Ma version.\n");
		disk[`${DIR}/d.md`] = file("Quatre", "Ailleurs.\n");
		expect(await emptyTrash("b", ["d", "e"])).toEqual({
			failed: ["d"],
			shared: [],
		});
		expect(disk[`${DIR}/d.md`]).toBe(file("Quatre", "Ailleurs.\n"));
		expect(disk[YAML]).toContain("trash:\n  - id: d # Quatre\n");
		expect(store().conflicts[`${DIR}/d.md`]).toBeDefined();
		expect(Object.values(drafts).join()).toContain("Ma version.");
	});

	it("garde un texte non enregistré dont le fichier a disparu", async () => {
		edit("d", "Ma version.\n");
		delete disk[`${DIR}/d.md`];
		expect(await emptyTrash("b", ["d"])).toEqual({ failed: ["d"], shared: [] });
		expect(Object.values(drafts).join()).toContain("Ma version.");
	});

	it("ne supprime pas un document restauré ailleurs entre-temps", async () => {
		intercept(
			"delete",
			changeOnce("title: T\nstory:\n  - id: e\ntrash:\n  - id: d\n"),
			"after",
		);
		expect(await emptyTrash("b", ["d", "e"])).toEqual({
			failed: [],
			shared: [],
		});
		expect(disk[`${DIR}/d.md`]).toBeUndefined();
		expect(disk[`${DIR}/e.md`]).toBeDefined();
		expect(disk[YAML]).toBe("title: T\nstory:\n  - id: e # Cinq\ntrash: []\n");
	});

	it("ne supprime rien dans le projet suivant", async () => {
		// Un enregistrement échoué a laissé un brouillon, retiré au suivant.
		edit("d", "Tapé.\n");
		locked.add(`${DIR}/d.md`);
		await autoSaveDocuments();
		expect(Object.keys(drafts)).toHaveLength(1);
		locked.clear();
		const deleted = vi.fn();
		intercept("delete", deleted);
		intercept("removeDraft", switchProject);
		await expect(emptyTrash("b", ["d", "e"])).rejects.toThrow();
		expect(deleted).not.toHaveBeenCalled();
	});

	it.each([false, true])(
		"ne touche pas au projet ouvert pendant une suppression (échec : %s)",
		async (isLocked) => {
			const path = `${DIR}/d.md`;
			if (isLocked) locked.add(path);
			useActiveDocumentStore.getState().setActiveDocument(path);
			const deleted = vi.fn();
			intercept("delete", () => {
				deleted();
				switchProject();
				edit("d", "Autre projet.\n");
			});
			await expect(emptyTrash("b", ["d", "e"])).rejects.toThrow();
			expect(deleted).toHaveBeenCalledTimes(1);
			expect(store().documents[path]).toBeDefined();
			expect(useActiveDocumentStore.getState().activeDocument).toBeNull();
			expect(disk[YAML]).toBe(MANUSCRIPT);
		},
	);

	it("retire une entrée dont le fichier n'existe déjà plus", async () => {
		delete disk[`${DIR}/d.md`];
		expect(await emptyTrash("b", ["d", "e"])).toEqual({
			failed: [],
			shared: [],
		});
		expect(disk[YAML]).toContain("trash: []\n");
	});

	it("ne supprime rien si le manuscrit ne peut pas être réécrit", async () => {
		disk[YAML] = "story: &l []\nx: 1\nstructuration: *l\ntrash:\n  - id: d\n";
		await expect(emptyTrash("b", ["d"])).rejects.toThrow(ManuscriptFormatError);
		expect(disk[`${DIR}/d.md`]).toBeDefined();
	});

	it("ne supprime pas un fichier encore utilisé sous une autre casse", async () => {
		disk[YAML] = "story:\n  - id: D\ntrash:\n  - id: d\n";
		expect(await emptyTrash("b", ["d"])).toEqual({ failed: [], shared: ["d"] });
		expect(disk[`${DIR}/d.md`]).toBeDefined();
	});
});

describe("renameBook", () => {
	it("ne change que le titre du tome", async () => {
		disk[YAML] = "# a\ntitle:  T # b\nstructuration:\n- a.md\n";
		await renameBook("b", "Nuit : fin");
		expect(disk[YAML]).toBe(
			'# a\ntitle:  "Nuit : fin" # b\nstructuration:\n- a.md\n',
		);
		delete disk[YAML];
		await renameBook("b", "Neuf");
		expect(disk[YAML]).toBe("title: Neuf\n");
	});

	it("n'écrit rien si le tome est introuvable ou invalide", async () => {
		await expect(renameBook("x", "N")).rejects.toThrow("notFound");
		expect(disk).not.toHaveProperty("books/x/manuscript.yaml");
		disk[YAML] = "title: [";
		await expect(renameBook("b", "N")).rejects.toThrow(ManuscriptFormatError);
		expect(disk[YAML]).toBe("title: [");
	});
});
