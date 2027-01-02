import { markdownToDoc } from "@shared/markdown";
import { getSchema } from "@tiptap/core";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { editorExtensions } from "@/routes/project/-components/editor/extensions";
import { startAutoSave } from "@/routes/project/-hooks/auto-save";
import {
	findRecoverableDrafts,
	ignoreDrafts,
	restoreDrafts,
} from "@/routes/project/-hooks/recovery";
import {
	autoSaveDocuments,
	checkExternalChanges,
	closeDocuments,
	discardDocuments,
	isConflictUnchanged,
	keepEditorVersion,
	postponeConflict,
	saveDocuments,
	takeDiskVersion,
} from "@/routes/project/-hooks/save-documents";
import {
	attachDocument,
	isUnsaved,
	useOpenDocumentsStore,
} from "@/stores/open-documents";

const PATH = "books/book1/scene1.md";
const META = "---\ntitle: Scène\n---\n";

const schema = getSchema(editorExtensions({ placeholder: "" }));
const node = (body: string) => schema.nodeFromJSON(markdownToDoc(body));
const file = (body: string) => `${META}\n${body}`;

const RESTORED = { failed: [], skipped: [] };
const SAVED = { failed: [], newlyFailed: [], conflicts: [], summaries: [] };

let disk: Record<string, string>;
let drafts: Record<string, string>;
let writeError: Error | null;
const writeFile = vi.fn(async (path: string, content: string) => {
	if (writeError) throw writeError;
	disk[path] = content;
});
const store = () => useOpenDocumentsStore.getState();

beforeEach(() => {
	disk = { [PATH]: file("Départ.\n") };
	drafts = {};
	writeError = null;
	writeFile.mockClear();
	vi.spyOn(console, "error").mockImplementation(() => undefined);
	const api = {
		projectFs: {
			readFile: async (path: string) => {
				if (path in disk) return disk[path];
				throw new Error("[projectFs:notFound]");
			},
			writeFile,
			createFile: async (path: string, content: string) => {
				disk[path] = content;
			},
			listDrafts: async () =>
				Object.entries(drafts).map(([id, content]) => ({ id, content })),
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
	openDocument("Ma version.\n");
});

afterEach(() => {
	vi.useRealTimers();
	vi.restoreAllMocks();
});

/** Document ouvert sur « Départ. », puis modifié. */
function openDocument(body: string): void {
	store().setDocument(PATH, {
		doc: node(body),
		saved: node("Départ.\n"),
		opened: node("Départ.\n"),
	});
}

const draftTexts = () =>
	Object.values(drafts).map((content) => JSON.parse(content).text);

describe("enregistrement", () => {
	it("écrit le document si le fichier n'a pas changé", async () => {
		expect(await saveDocuments()).toEqual(SAVED);
		expect(disk[PATH]).toBe(file("Ma version.\n"));
		expect(isUnsaved(store().documents[PATH])).toBe(false);
	});

	it("n'écrase pas un fichier changé à l'extérieur", async () => {
		disk[PATH] = file("Ailleurs.\n");
		expect(await saveDocuments()).toEqual({
			...SAVED,
			conflicts: [PATH],
		});
		expect(disk[PATH]).toBe(file("Ailleurs.\n"));
		expect(store().conflicts[PATH]?.postponed).toBe(false);
	});

	it("garde un front matter changé à l'extérieur, sans conflit", async () => {
		disk[PATH] = "---\ntitle: Renommée\n---\n\nDépart.\n";
		expect(await saveDocuments()).toEqual(SAVED);
		expect(disk[PATH]).toBe("---\ntitle: Renommée\n---\n\nMa version.\n");
	});
});

describe("détection", () => {
	it("ne prend pas notre propre enregistrement pour un changement", async () => {
		await Promise.all([saveDocuments(), checkExternalChanges()]);
		store().setDoc(PATH, node("Suite.\n"));
		await checkExternalChanges();
		expect(store().conflicts).toEqual({});
	});

	it("ne signale rien si le même changement est fait des deux côtés", async () => {
		disk[PATH] = file("Ma version.\n");
		await checkExternalChanges();
		expect(store().conflicts).toEqual({});
		expect(isUnsaved(store().documents[PATH])).toBe(false);
	});

	it("oublie le conflit si le fichier revient à son état de départ", async () => {
		disk[PATH] = file("Ailleurs.\n");
		await checkExternalChanges();
		expect(store().conflicts[PATH]).toBeDefined();
		disk[PATH] = file("Départ.\n");
		await checkExternalChanges();
		expect(store().conflicts).toEqual({});
	});
});

describe("choix", () => {
	beforeEach(async () => {
		disk[PATH] = file("Ailleurs.\n");
		await checkExternalChanges();
	});

	it("reprend la version du disque", () => {
		takeDiskVersion(PATH);
		const document = store().documents[PATH];
		expect(document.doc.textContent).toBe("Ailleurs.");
		expect(isUnsaved(document)).toBe(false);
		expect(store().conflicts).toEqual({});
	});

	it("garde la version de l'éditeur", async () => {
		await keepEditorVersion(PATH);
		expect(disk[PATH]).toBe(file("Ma version.\n"));
		expect(isUnsaved(store().documents[PATH])).toBe(false);
		expect(store().conflicts).toEqual({});
	});

	it("repose la question si le fichier a encore changé", async () => {
		disk[PATH] = file("Encore.\n");
		expect((await keepEditorVersion(PATH)).conflicts).toEqual([PATH]);
		expect(disk[PATH]).toBe(file("Encore.\n"));
	});

	it("vérifie, sans rien écrire, que le fichier est celui qui a été comparé", async () => {
		const compared = store().conflicts[PATH].body;
		expect(await isConflictUnchanged(PATH, compared)).toBe(true);

		disk[PATH] = file("Encore.\n");
		expect(await isConflictUnchanged(PATH, compared)).toBe(false);
		expect(store().conflicts[PATH].body).toBe("\nEncore.\n");

		// Revenu à son état de départ : plus de conflit.
		disk[PATH] = file("Départ.\n");
		expect(await isConflictUnchanged(PATH, compared)).toBe(false);
		expect(store().conflicts).toEqual({});
		expect(store().documents[PATH].doc.textContent).toBe("Ma version.");
		expect(writeFile).not.toHaveBeenCalled();
	});

	it("laisse choisir ce qui a été comparé si le fichier a disparu", async () => {
		delete disk[PATH];
		const { body } = store().conflicts[PATH];
		expect(await isConflictUnchanged(PATH, body)).toBe(true);
	});

	it("attend l'enregistrement ou un autre changement si on remet à plus tard", async () => {
		postponeConflict(PATH);
		await checkExternalChanges();
		expect(store().conflicts[PATH]?.postponed).toBe(true);
		await saveDocuments();
		expect(store().conflicts[PATH]?.postponed).toBe(false);
		expect(disk[PATH]).toBe(file("Ailleurs.\n"));
	});
});

describe("rechargement", () => {
	it("suit le disque si le document n'est pas modifié", async () => {
		openDocument("Départ.\n");
		disk[PATH] = file("Ailleurs.\n");
		await checkExternalChanges();
		const { doc, opened } = store().documents[PATH];
		expect(doc.textContent).toBe("Ailleurs.");
		expect(opened.textContent).toBe("Ailleurs.");
		expect(store().conflicts).toEqual({});
	});

	it("garde une espace finale après notre propre enregistrement", async () => {
		const paragraph = schema.node("paragraph", null, [schema.text("Suite. ")]);
		const doc = schema.node("doc", null, [paragraph]);
		store().setDoc(PATH, doc);
		await saveDocuments();
		await checkExternalChanges();
		expect(disk[PATH]).toBe(file("Suite.\n"));
		expect(store().documents[PATH].doc).toBe(doc);
		expect(isUnsaved(store().documents[PATH])).toBe(false);
	});
});

describe("ouverture dans un éditeur", () => {
	// Chaque éditeur a son propre schéma.
	const stale = () =>
		getSchema(editorExtensions({ placeholder: "" })).nodeFromJSON(
			markdownToDoc("Départ.\n"),
		);

	it("n'écrase pas un fichier rechargé depuis la création de l'éditeur", async () => {
		openDocument("Départ.\n");
		const editorDoc = stale();
		disk[PATH] = file("Ailleurs.\n");
		await checkExternalChanges();
		const shown = attachDocument(PATH, editorDoc);
		expect(shown.textContent).toBe("Ailleurs.");
		expect(shown.type.schema).toBe(editorDoc.type.schema);
		expect(isUnsaved(store().documents[PATH])).toBe(false);
		await autoSaveDocuments();
		expect(disk[PATH]).toBe(file("Ailleurs.\n"));
	});

	it("garde les modifications en attente", () => {
		expect(attachDocument(PATH, stale()).textContent).toBe("Ma version.");
		expect(isUnsaved(store().documents[PATH])).toBe(true);
	});
});

describe("enregistrement automatique", () => {
	const type = (text: string) => store().setDoc(PATH, node(`${text}\n`));
	let stop: () => void;
	let save: ReturnType<typeof vi.fn<() => Promise<boolean>>>;

	beforeEach(() => {
		vi.useFakeTimers();
		save = vi.fn(async () => {
			const { failed, conflicts } = await autoSaveDocuments();
			return failed.length === 0 && conflicts.length === 0;
		});
		stop = startAutoSave(save);
	});
	afterEach(() => stop());

	it("enregistre 2 s après la dernière frappe", async () => {
		type("Un");
		await vi.advanceTimersByTimeAsync(1_500);
		type("Un deux");
		await vi.advanceTimersByTimeAsync(1_900);
		expect(writeFile).not.toHaveBeenCalled();
		await vi.advanceTimersByTimeAsync(200);
		expect(disk[PATH]).toBe(file("Un deux\n"));
		// Rien ne relance de lui-même une fois tout enregistré.
		await vi.advanceTimersByTimeAsync(60_000);
		expect(writeFile).toHaveBeenCalledTimes(1);
	});

	it("enregistre toutes les 10 s pendant une frappe continue", async () => {
		for (let i = 0; i < 21; i++) {
			type(`Mot ${i}`);
			await vi.advanceTimersByTimeAsync(1_000);
		}
		expect(writeFile).toHaveBeenCalledTimes(2);
	});

	it("enregistre quand la fenêtre perd le focus", async () => {
		type("Un");
		window.dispatchEvent(new Event("blur"));
		await vi.advanceTimersByTimeAsync(0);
		expect(disk[PATH]).toBe(file("Un\n"));
	});

	it("retente après un échec, puis s'arrête", async () => {
		writeError = new Error("plein");
		type("Un");
		await vi.advanceTimersByTimeAsync(2_000);
		expect(isUnsaved(store().documents[PATH])).toBe(true);
		await vi.advanceTimersByTimeAsync(20_000);
		expect(writeFile).toHaveBeenCalledTimes(1);
		writeError = null;
		await vi.advanceTimersByTimeAsync(10_000);
		expect(disk[PATH]).toBe(file("Un\n"));
		save.mockClear();
		stop();
		type("Deux");
		await vi.advanceTimersByTimeAsync(60_000);
		expect(save).not.toHaveBeenCalled();
	});

	it("ne signale qu'une fois un échec qui dure", async () => {
		writeError = new Error("plein");
		expect((await autoSaveDocuments()).newlyFailed).toEqual([PATH]);
		const { failed, newlyFailed } = await autoSaveDocuments();
		expect({ failed, newlyFailed }).toEqual({
			failed: [PATH],
			newlyFailed: [],
		});
		writeError = null;
		await autoSaveDocuments();
		writeError = new Error("plein");
		type("Encore");
		expect((await autoSaveDocuments()).newlyFailed).toEqual([PATH]);
	});

	it.each([
		["annulée", () => type("Départ.")],
		["remplacée par la version du disque", () => takeDiskVersion(PATH)],
	])(
		"signale un nouvel échec si la modification a été %s",
		async (_, settle) => {
			writeError = new Error("plein");
			await autoSaveDocuments();
			disk[PATH] = file("Ailleurs.\n");
			await checkExternalChanges();
			disk[PATH] = file("Départ.\n");
			settle();
			expect(await autoSaveDocuments()).toEqual(SAVED);
			type("Encore");
			disk[PATH] = file(store().documents[PATH].saved.textContent);
			expect((await autoSaveDocuments()).newlyFailed).toEqual([PATH]);
		},
	);

	it("signale un conflit sans reposer la question remise à plus tard", async () => {
		disk[PATH] = file("Ailleurs.\n");
		expect((await autoSaveDocuments()).conflicts).toEqual([PATH]);
		expect(store().conflicts[PATH]?.postponed).toBe(false);
		postponeConflict(PATH);
		type("Suite");
		await vi.advanceTimersByTimeAsync(2_000);
		expect(store().conflicts[PATH]?.postponed).toBe(true);
		expect(disk[PATH]).toBe(file("Ailleurs.\n"));
		disk[PATH] = file("Encore.\n");
		await autoSaveDocuments();
		expect(store().conflicts[PATH]?.postponed).toBe(false);
	});

	it("n'écrit pas si la modification est annulée pendant la lecture", async () => {
		disk[PATH] = file("Ailleurs.\n");
		const saving = autoSaveDocuments();
		await Promise.resolve();
		type("Départ.");
		await saving;
		expect(disk[PATH]).toBe(file("Ailleurs.\n"));
	});
});

describe("brouillons", () => {
	const conflict = async () => {
		disk[PATH] = file("Ailleurs.\n");
		await checkExternalChanges();
	};

	it("copie un document en conflit, et suit sa saisie", async () => {
		await conflict();
		expect(draftTexts()).toEqual(["Ma version.\n"]);
		postponeConflict(PATH);
		store().setDoc(PATH, node("Suite.\n"));
		await autoSaveDocuments();
		expect(draftTexts()).toEqual(["Suite.\n"]);
	});

	it("supprime le brouillon une fois le document enregistré", async () => {
		writeError = new Error("plein");
		await autoSaveDocuments();
		expect(draftTexts()).toEqual(["Ma version.\n"]);
		writeError = null;
		await autoSaveDocuments();
		expect(drafts).toEqual({});
	});

	it("supprime le brouillon si la version du disque est reprise", async () => {
		await conflict();
		takeDiskVersion(PATH);
		await checkExternalChanges();
		expect(drafts).toEqual({});
	});

	it("abandonne tout à la fermeture sans enregistrer", async () => {
		await conflict();
		await discardDocuments();
		expect(drafts).toEqual({});
		expect(store().documents).toEqual({});
		expect(disk[PATH]).toBe(file("Ailleurs.\n"));
	});
});

describe("reprise", () => {
	const draft = (values: object = {}) =>
		JSON.stringify({
			version: 1,
			path: PATH,
			base: "Départ.\n",
			text: "Repris.\n",
			date: "2026-10-01T10:00:00.000Z",
			...values,
		});

	beforeEach(() => closeDocuments());

	it("restaure le texte, puis l'enregistre et supprime le brouillon", async () => {
		drafts = { a: draft() };
		const found = await findRecoverableDrafts();
		expect(found).toMatchObject([{ title: "Scène", missing: false }]);
		expect(await restoreDrafts(found)).toEqual(RESTORED);
		const { doc, opened } = store().documents[PATH];
		expect(doc.textContent).toBe("Repris.");
		expect(opened.textContent).toBe("Départ.");
		expect(Object.keys(drafts)).toEqual(["a"]);
		await autoSaveDocuments();
		expect(disk[PATH]).toBe(file("Repris.\n"));
		expect(drafts).toEqual({});
	});

	it("signale un conflit si le disque a changé", async () => {
		drafts = { a: draft() };
		disk[PATH] = file("Ailleurs.\n");
		await restoreDrafts(await findRecoverableDrafts());
		expect(store().conflicts[PATH]?.postponed).toBe(false);
		expect(draftTexts()).toEqual(["Repris.\n"]);
		expect(Object.keys(drafts)).toEqual(["a"]);
	});

	it("supprime un brouillon déjà enregistré dans le fichier", async () => {
		drafts = { a: draft({ text: "Départ.\n" }) };
		expect(await findRecoverableDrafts()).toEqual([]);
		expect(drafts).toEqual({});
	});

	it("laisse sur le disque un brouillon illisible", async () => {
		const before = {
			a: "{",
			b: draft({ version: 2 }),
			c: draft({ path: "../dehors.md" }),
			d: draft({ path: "/etc/x.md" }),
			e: draft({ path: ".passage/x.md" }),
			f: draft({ path: "project.passage" }),
		};
		drafts = { ...before };
		expect(await findRecoverableDrafts()).toEqual([]);
		expect(drafts).toEqual(before);
	});

	it("ne reprend que le plus récent, sans perdre l'autre", async () => {
		drafts = {
			a: draft({ text: "Ancien.\n" }),
			b: draft({ date: "2026-10-02T10:00:00.000Z" }),
		};
		const result = await restoreDrafts(await findRecoverableDrafts());
		expect(result).toEqual({ failed: [], skipped: [PATH] });
		await autoSaveDocuments();
		expect(disk[PATH]).toBe(file("Repris.\n"));
		expect(draftTexts()).toEqual(["Ancien.\n"]);
	});

	it("recrée un fichier disparu", async () => {
		drafts = { a: draft() };
		disk = {};
		const found = await findRecoverableDrafts();
		expect(found).toMatchObject([{ title: "scene1", missing: true }]);
		expect(await restoreDrafts(found)).toEqual(RESTORED);
		await autoSaveDocuments();
		expect(disk[PATH]).toBe("Repris.\n");
	});

	it("supprime les brouillons ignorés", async () => {
		drafts = { a: draft() };
		await ignoreDrafts(await findRecoverableDrafts());
		expect(drafts).toEqual({});
		expect(disk[PATH]).toBe(file("Départ.\n"));
	});
});
