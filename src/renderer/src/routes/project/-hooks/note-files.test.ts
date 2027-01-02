import { markdownToDoc } from "@shared/markdown";
import { getSchema } from "@tiptap/core";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { editorExtensions } from "@/routes/project/-components/editor/extensions";
import { UnsavedTextError } from "@/routes/project/-hooks/document-files";
import { DocumentHeaderError } from "@/routes/project/-hooks/document-header";
import {
	CategoryChangedError,
	CategoryConfigError,
	createCategory,
	createNote,
	deleteCategory,
	deleteNote,
	inspectCategory,
	renameCategory,
	renameNote,
} from "@/routes/project/-hooks/note-files";
import {
	autoSaveDocuments,
	checkExternalChanges,
	closeDocuments,
} from "@/routes/project/-hooks/save-documents";
import { useActiveDocumentStore } from "@/stores/active-document";
import { useOpenDocumentsStore } from "@/stores/open-documents";
import { useProjectTreeStore } from "@/stores/project-tree";

const DIR = "notes/lieux";
const ALICE = `${DIR}/alice.md`;
const CONFIG = `${DIR}/config.yaml`;
const NOTE = "---\n# note\ntitle:   Alice # a\nx:  [1,  2]\n---\n\nTexte.\n";

const schema = getSchema(editorExtensions({ placeholder: "" }));
const node = (body: string) => schema.nodeFromJSON(markdownToDoc(body));
const store = () => useOpenDocumentsStore.getState();
const active = () => useActiveDocumentStore.getState();

/** Fichiers par chemin. Un dossier vide a un chemin qui finit par « / ». */
let disk: Record<string, string>;
let drafts: Record<string, string>;
let deleted: string[];
/** Appelé avant chaque appel, comme un autre programme qui agit en même temps. */
let onCall: (method: string, path: string) => void;

const isInside = (dir: string) => (path: string) => path.startsWith(`${dir}/`);
const failure = (code: string) => new Error(`[projectFs:${code}]`);

beforeEach(() => {
	disk = { [ALICE]: NOTE, [CONFIG]: "title: Lieux\n", "notes/vide/": "" };
	drafts = {};
	deleted = [];
	onCall = () => undefined;
	vi.spyOn(console, "error").mockImplementation(() => undefined);
	const methods: Record<
		string,
		(path: string, content?: string) => Promise<unknown>
	> = {
		readFile: async (path) => {
			if (path in disk) return disk[path];
			throw failure("notFound");
		},
		writeFile: async (path, content = "") => {
			disk[path] = content;
		},
		createFile: async (path, content = "") => {
			if (path in disk) throw failure("alreadyExists");
			disk[path] = content;
		},
		createDirectory: async (path) => {
			if (Object.keys(disk).some(isInside(path))) {
				throw failure("alreadyExists");
			}
			disk[`${path}/`] = "";
		},
		listDirectory: async (dir) => {
			const paths = Object.keys(disk).filter(isInside(dir));
			if (paths.length === 0) throw failure("notFound");
			const names = new Set<string>();
			for (const path of paths) {
				const parts = path.slice(dir.length + 1).split("/");
				for (let i = 1; i <= parts.length; i++) {
					const name = parts.slice(0, i).join("/");
					if (name && !name.endsWith("/")) names.add(name);
				}
			}
			return [...names].sort().map((path) => ({
				path,
				isDirectory: !(`${dir}/${path}` in disk),
				version: disk[`${dir}/${path}`] ?? "",
			}));
		},
		delete: async (target) => {
			deleted.push(target);
			const paths = Object.keys(disk).filter(
				(path) => path === target || isInside(target)(path),
			);
			if (paths.length === 0) throw failure("unknown");
			for (const path of paths) delete disk[path];
		},
		readTree: async () => ({
			kind: "directory",
			name: "p",
			path: "",
			children: [],
		}),
		writeDraft: async (id, content = "") => {
			drafts[id] = content;
		},
		removeDraft: async (id) => {
			delete drafts[id];
		},
	};
	const projectFs = Object.fromEntries(
		Object.entries(methods).map(([name, method]) => [
			name,
			async (path: string, content?: string) => {
				await new Promise((resolve) => setTimeout(resolve, 1));
				onCall(name, path);
				return method(path, content);
			},
		]),
	);
	vi.stubGlobal(
		"window",
		Object.assign(new EventTarget(), { api: { projectFs } }),
	);
	closeDocuments();
	active().reset();
});

afterEach(() => {
	vi.restoreAllMocks();
});

/** Ouvre la note Alice et y tape un texte. */
function edit(body: string): void {
	const saved = node("Texte.\n");
	store().setDocument(ALICE, { doc: node(body), saved, opened: saved });
	active().setActiveDocument(ALICE);
}

describe("notes", () => {
	it("crée une note au nom lisible et unique", async () => {
		disk[`${DIR}/BOB.md`] = "";
		disk[`${DIR}/autre.md`] = "---\nid: bob-2\n---\n";
		const [first, second] = await Promise.all([
			createNote("lieux", "Bob"),
			createNote("lieux", "Bob"),
		]);
		expect([first, second]).toEqual([`${DIR}/bob-3.md`, `${DIR}/bob-4.md`]);
		expect(disk[first]).toBe("---\nid: bob-3\ntitle: Bob\n---\n");
		expect(disk[await createNote("lieux", "東京 : 1984")]).toBe(
			'---\nid: "1984"\ntitle: 東京 : 1984\n---\n'.replace(
				"title: 東京 : 1984",
				'title: "東京 : 1984"',
			),
		);
	});

	it("ne recrée pas une catégorie disparue", async () => {
		await expect(createNote("perdue", "Bob")).rejects.toThrow("notFound");
		await expect(renameCategory("perdue", "Bob")).rejects.toThrow("notFound");
		expect(Object.keys(disk)).toHaveLength(3);
	});

	it("ne change que le titre, pendant la saisie", async () => {
		edit("Tapé.\n");
		await Promise.all([renameNote(ALICE, "Alicia"), checkExternalChanges()]);
		expect(disk[ALICE]).toBe(NOTE.replace("Alice", "Alicia"));
		expect(store().conflicts).toEqual({});
		await autoSaveDocuments();
		expect(disk[ALICE]).toContain("\n\nTapé.\n");
		expect(disk[ALICE]).not.toContain("id:");
	});

	it("refuse de renommer si l'en-tête est invalide", async () => {
		disk[ALICE] = "---\ntitle: [\n---\n";
		await expect(renameNote(ALICE, "A")).rejects.toThrow(DocumentHeaderError);
		expect(disk[ALICE]).toBe("---\ntitle: [\n---\n");
	});

	it("enregistre le texte puis supprime la note", async () => {
		edit("Tapé.\n");
		let content = "";
		onCall = (method) => {
			if (method === "delete") content = disk[ALICE];
		};
		await deleteNote(ALICE);
		expect(content).toContain("Tapé.");
		expect(disk[ALICE]).toBeUndefined();
		expect(store().documents).toEqual({});
		expect(active().activeDocument).toBeNull();
		// Déjà supprimée ailleurs.
		await deleteNote(ALICE);
	});

	it("garde une note dont le texte est en conflit", async () => {
		edit("Ma version.\n");
		disk[ALICE] = NOTE.replace("Texte", "Ailleurs");
		await expect(deleteNote(ALICE)).rejects.toThrow(UnsavedTextError);
		expect(deleted).toEqual([]);
		expect(active().activeDocument).toBe(ALICE);
		expect(Object.values(drafts).join()).toContain("Ma version.");
	});
});

describe("catégories", () => {
	it("crée un dossier unique, et notes/ s'il manque", async () => {
		expect(await createCategory("Lieux")).toBe("lieux-2");
		expect(disk["notes/lieux-2/config.yaml"]).toBe("title: Lieux\n");
		disk = {};
		expect(await createCategory("Objets clés")).toBe("objets-cles");
		expect(disk["notes/objets-cles/config.yaml"]).toBe("title: Objets clés\n");
	});

	it("renomme dans config.yaml, créé au besoin", async () => {
		disk[CONFIG] = "# a\nname: Lieux # b\nprefix:  [x]\n";
		await renameCategory("lieux", "Endroits");
		expect(disk[CONFIG]).toBe("# a\ntitle: Endroits # b\nprefix:  [x]\n");
		await renameCategory("vide", "Plein");
		expect(disk["notes/vide/config.yaml"]).toBe("title: Plein\n");
	});

	it("n'écrit rien si config.yaml est invalide", async () => {
		disk[CONFIG] = "title: [";
		await expect(renameCategory("lieux", "A")).rejects.toThrow(
			CategoryConfigError,
		);
		expect(disk[CONFIG]).toBe("title: [");
	});

	it("enregistre, montre tout, puis supprime le dossier", async () => {
		disk[`${DIR}/sous/photo.jpg`] = "";
		edit("Tapé.\n");
		const entries = await inspectCategory("lieux");
		expect(entries.map(({ path }) => path)).toEqual([
			"alice.md",
			"config.yaml",
			"sous",
			"sous/photo.jpg",
		]);
		expect(disk[ALICE]).toContain("Tapé.");
		await deleteCategory("lieux", entries);
		expect(deleted).toEqual([DIR]);
		expect(Object.keys(disk)).toEqual(["notes/vide/"]);
		expect(store().documents).toEqual({});
		expect(active().activeDocument).toBeNull();
	});

	it.each<[string, () => void]>([
		[
			"ajouté",
			() => {
				disk[`${DIR}/sous/x.txt`] = "";
			},
		],
		[
			"modifié",
			() => {
				disk[ALICE] = "Autre.";
			},
		],
		[
			"retiré",
			() => {
				delete disk[ALICE];
			},
		],
	])("ne supprime rien si un fichier a été %s", async (_name, change) => {
		const entries = await inspectCategory("lieux");
		change();
		await expect(deleteCategory("lieux", entries)).rejects.toThrow(
			CategoryChangedError,
		);
		expect(deleted).toEqual([]);
	});

	it("ne supprime rien si un texte est en conflit", async () => {
		const entries = await inspectCategory("lieux");
		edit("Ma version.\n");
		disk[ALICE] = NOTE.replace("Texte", "Ailleurs");
		await expect(inspectCategory("lieux")).rejects.toThrow(UnsavedTextError);
		await expect(deleteCategory("lieux", entries)).rejects.toThrow(
			UnsavedTextError,
		);
		expect(deleted).toEqual([]);
		expect(store().documents[ALICE]).toBeDefined();
	});

	it("ne supprime rien si du texte est saisi pendant la vérification", async () => {
		const entries = await inspectCategory("lieux");
		onCall = (method) => {
			if (method === "listDirectory") edit("Tapé.\n");
		};
		await expect(deleteCategory("lieux", entries)).rejects.toThrow(
			UnsavedTextError,
		);
		expect(deleted).toEqual([]);
	});

	it("ne supprime pas une autre catégorie au nom voisin", async () => {
		const other = "notes/lieux-2/b.md";
		const saved = node("B.\n");
		disk[other] = "B.\n";
		store().setDocument(other, { doc: saved, saved, opened: saved });
		await deleteCategory("lieux", await inspectCategory("lieux"));
		expect(disk[other]).toBeDefined();
		expect(Object.keys(store().documents)).toEqual([other]);
	});
});

it.each<[string, string, () => Promise<unknown>]>([
	["créer une note", "listDirectory", () => createNote("lieux", "A")],
	["renommer une note", "readFile", () => renameNote(ALICE, "A")],
	["supprimer une note", "writeFile", () => deleteNote(ALICE)],
	["créer une catégorie", "listDirectory", () => createCategory("A")],
	["finir une catégorie", "createDirectory", () => createCategory("A")],
	["renommer une catégorie", "readFile", () => renameCategory("lieux", "A")],
	[
		"supprimer une catégorie",
		"listDirectory",
		() => deleteCategory("lieux", []),
	],
])(
	"n'agit pas dans le projet suivant : %s",
	async (name, during, operation) => {
		if (name === "supprimer une note") edit("Tapé.\n");
		const later: string[] = [];
		let isSwitched = false;
		onCall = (method) => {
			if (isSwitched && method !== "readFile") later.push(method);
			if (isSwitched || method !== during) return;
			isSwitched = true;
			useProjectTreeStore.getState().reset();
			active().reset();
			closeDocuments();
		};
		await expect(operation()).rejects.toThrow("fermé");
		expect(isSwitched).toBe(true);
		expect(later).toEqual([]);
	},
);
