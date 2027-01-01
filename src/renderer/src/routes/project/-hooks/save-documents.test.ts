import { markdownToDoc } from "@shared/markdown";
import { getSchema } from "@tiptap/core";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { editorExtensions } from "@/routes/project/-components/editor/extensions";
import {
	checkExternalChanges,
	keepEditorVersion,
	postponeConflict,
	saveDocuments,
	takeDiskVersion,
} from "@/routes/project/-hooks/save-documents";
import { isUnsaved, useOpenDocumentsStore } from "@/stores/open-documents";

const PATH = "books/book1/scene1.md";
const META = "---\ntitle: Scène\n---\n";

const schema = getSchema(editorExtensions({ placeholder: "" }));
const node = (body: string) => schema.nodeFromJSON(markdownToDoc(body));
const file = (body: string) => `${META}\n${body}`;

let disk: Record<string, string>;
const store = () => useOpenDocumentsStore.getState();

beforeEach(() => {
	disk = { [PATH]: file("Départ.\n") };
	vi.stubGlobal("window", {
		api: {
			projectFs: {
				readFile: async (path: string) => disk[path],
				writeFile: async (path: string, content: string) => {
					disk[path] = content;
				},
			},
		},
	});
	store().reset();
	store().setDocument(PATH, {
		doc: node("Ma version.\n"),
		saved: node("Départ.\n"),
	});
});

describe("enregistrement", () => {
	it("écrit le document si le fichier n'a pas changé", async () => {
		expect(await saveDocuments()).toEqual({ failed: [], conflicts: [] });
		expect(disk[PATH]).toBe(file("Ma version.\n"));
		expect(isUnsaved(store().documents[PATH])).toBe(false);
	});

	it("n'écrase pas un fichier changé à l'extérieur", async () => {
		disk[PATH] = file("Ailleurs.\n");
		expect(await saveDocuments()).toEqual({ failed: [], conflicts: [PATH] });
		expect(disk[PATH]).toBe(file("Ailleurs.\n"));
		expect(store().conflicts[PATH]?.postponed).toBe(false);
	});

	it("garde un front matter changé à l'extérieur, sans conflit", async () => {
		disk[PATH] = "---\ntitle: Renommée\n---\n\nDépart.\n";
		expect(await saveDocuments()).toEqual({ failed: [], conflicts: [] });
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

	it("attend l'enregistrement ou un autre changement si on remet à plus tard", async () => {
		postponeConflict(PATH);
		await checkExternalChanges();
		expect(store().conflicts[PATH]?.postponed).toBe(true);
		await saveDocuments();
		expect(store().conflicts[PATH]?.postponed).toBe(false);
		expect(disk[PATH]).toBe(file("Ailleurs.\n"));
	});
});
