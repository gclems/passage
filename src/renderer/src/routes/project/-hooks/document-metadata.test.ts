import { parseMarkdown } from "@shared/markdown";
import { getSchema } from "@tiptap/core";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { editorExtensions } from "@/routes/project/-components/editor/extensions";
import { startAutoSave } from "@/routes/project/-hooks/auto-save";
import { DocumentHeaderError } from "@/routes/project/-hooks/document-header";
import {
	addLabel,
	changeField,
	commitLabelInput,
	FieldChangedError,
	keepTypedSummary,
	leaveSummary,
	removeLabel,
	takeDiskSummary,
	typeSummary,
} from "@/routes/project/-hooks/document-metadata";
import {
	autoSaveDocuments,
	checkExternalChanges,
	closeDocuments,
	enqueue,
	saveBeforeTrash,
	saveDocuments,
} from "@/routes/project/-hooks/save-documents";
import { useActiveDocumentStore } from "@/stores/active-document";
import { useDocumentFieldsStore } from "@/stores/document-fields";
import { hasUnsaved, useOpenDocumentsStore } from "@/stores/open-documents";
import { useProjectTreeStore } from "@/stores/project-tree";

const PATH = "books/b/a.md";
const HEADER = "title: A # t\nstatus: draft\nx:  [1,  2]";
const BODY = "\n\nUn  texte\n* mal   formé *  \n\n\n";
const file = (header: string, body = BODY) => `---\n${header}\n---\n${body}`;

const schema = getSchema(editorExtensions({ placeholder: "" }));
const node = (text: string) =>
	schema.node("doc", null, [schema.node("paragraph", null, schema.text(text))]);

let disk: Record<string, string>;
let isLocked: boolean;
const store = () => useOpenDocumentsStore.getState();
const shown = () => useDocumentFieldsStore.getState().current?.fields;
const summary = () => parseMarkdown(disk[PATH]).meta.get("summary");

beforeEach(() => {
	disk = { [PATH]: file(HEADER) };
	isLocked = false;
	vi.spyOn(console, "error").mockImplementation(() => undefined);
	const projectFs = {
		readFile: async (path: string) => {
			await new Promise((resolve) => setTimeout(resolve, 1));
			if (path in disk) return disk[path];
			throw new Error("[projectFs:notFound]");
		},
		writeFile: async (path: string, content: string) => {
			await new Promise((resolve) => setTimeout(resolve, 1));
			if (isLocked) throw new Error("[projectFs:permissionDenied]");
			disk[path] = content;
		},
		readTree: async () => ({}),
		writeDraft: async () => undefined,
		removeDraft: async () => undefined,
	};
	vi.stubGlobal("window", {
		api: { projectFs },
		addEventListener: () => undefined,
		removeEventListener: () => undefined,
	});
	useActiveDocumentStore.getState().setActiveDocument(PATH);
});

afterEach(async () => {
	await enqueue(async () => undefined);
	closeDocuments();
	useActiveDocumentStore.getState().reset();
	vi.restoreAllMocks();
	vi.unstubAllGlobals();
});

describe("type, statut et point de vue", () => {
	it("ne change que la clé visée", async () => {
		await changeField(PATH, "pov", "characters.alice", "");
		await changeField(PATH, "status", "final", "draft");
		expect(disk[PATH]).toBe(
			file("title: A # t\nstatus: final\npov: characters.alice\nx:  [1,  2]"),
		);
		expect(shown()).toMatchObject({
			status: "final",
			pov: "characters.alice",
		});
	});

	it("accepte un second choix avant la fin du premier", async () => {
		await Promise.all([
			changeField(PATH, "status", "revised", "draft"),
			changeField(PATH, "status", "final", "revised"),
		]);
		expect(disk[PATH]).toContain("status: final");
		expect(useDocumentFieldsStore.getState().pending).toBe(0);
	});

	it("garde le dernier de plusieurs choix rapides", async () => {
		await addLabel(PATH, "a");
		const statuses: (string | undefined)[] = [];
		const unsubscribe = useDocumentFieldsStore.subscribe(({ current }) =>
			statuses.push(current?.fields?.status),
		);
		// Comme la fiche : chaque choix part de la valeur affichée, pendant que
		// les précédents s'écrivent.
		const changes: Promise<void>[] = [];
		for (let step = 1; step <= 6; step++) {
			const previous = shown()?.status ?? "";
			expect(previous).toBe(step === 1 ? "draft" : `s${step - 1}`);
			changes.push(changeField(PATH, "status", `s${step}`, previous));
			await new Promise((resolve) => setTimeout(resolve, 1));
		}
		await Promise.all(changes);
		unsubscribe();
		expect(disk[PATH]).toContain("status: s6\n");
		expect(statuses).toEqual([...statuses].sort());
		expect(shown()?.status).toBe("s6");
	});

	it("revient à la valeur du disque si l'écriture échoue", async () => {
		await addLabel(PATH, "a");
		isLocked = true;
		const change = changeField(PATH, "status", "final", "draft");
		expect(shown()?.status).toBe("final");
		await expect(change).rejects.toThrow();
		expect(shown()?.status).toBe("draft");
	});

	it("n'écrase pas un changement externe du même champ", async () => {
		disk[PATH] = file("status: publié");
		await expect(changeField(PATH, "status", "final", "draft")).rejects.toThrow(
			FieldChangedError,
		);
		expect(disk[PATH]).toBe(file("status: publié"));
		expect(shown()?.status).toBe("publié");
	});

	it("garde un changement externe d'un autre champ ou du texte", async () => {
		disk[PATH] = file("status: draft\nlabels: [z]", "\nAilleurs.\n");
		await changeField(PATH, "status", "final", "draft");
		expect(disk[PATH]).toBe(
			file("status: final\nlabels: [z]", "\nAilleurs.\n"),
		);
	});

	it.each(["title: [", "du texte", "status: [a]"])(
		"n'écrit rien dans l'en-tête %j",
		async (header) => {
			disk[PATH] = file(header);
			await expect(changeField(PATH, "status", "a", "")).rejects.toThrow(
				DocumentHeaderError,
			);
			expect(disk[PATH]).toBe(file(header));
		},
	);

	it("n'écrit pas dans le projet suivant", async () => {
		const change = changeField(PATH, "status", "final", "draft");
		useProjectTreeStore.getState().reset();
		await expect(change).rejects.toThrow();
		expect(disk[PATH]).toBe(file(HEADER));
	});

	it("ne touche ni au texte en conflit, ni à son conflit", async () => {
		store().setDocument(PATH, {
			doc: node("À moi."),
			saved: node("Départ."),
			opened: node("Départ."),
		});
		await checkExternalChanges();
		const { conflicts, documents } = store();
		expect(conflicts[PATH]).toBeDefined();
		await changeField(PATH, "status", "final", "draft");
		typeSummary(PATH, "Résumé");
		await autoSaveDocuments();
		expect(store().conflicts).toBe(conflicts);
		expect(store().documents).toBe(documents);
		expect(disk[PATH].endsWith(`---\n${BODY}`)).toBe(true);
		expect(summary()).toBe("Résumé");
	});
});

describe("étiquettes", () => {
	it("fusionne avec celles du disque", async () => {
		await addLabel(PATH, "a");
		disk[PATH] = disk[PATH].replace("  - a\n", "  - a\n  - ailleurs\n");
		await addLabel(PATH, "b");
		await addLabel(PATH, "B");
		await removeLabel(PATH, "a");
		expect(shown()?.labels).toEqual(["ailleurs", "b"]);
	});

	it("garde l'étiquette en cours de saisie si elle ne peut pas être écrite", async () => {
		isLocked = true;
		store().setLabelInput({ path: PATH, text: " tension " });
		await expect(commitLabelInput()).rejects.toThrow();
		expect(store().labelInput?.text).toBe(" tension ");
		expect(hasUnsaved()).toBe(true);
		isLocked = false;
		await commitLabelInput();
		expect(shown()?.labels).toEqual(["tension"]);
		expect(hasUnsaved()).toBe(false);
	});
});

describe("résumé", () => {
	it("est enregistré avec les textes, puis suit le fichier", async () => {
		typeSummary(PATH, "Un\ndeux ");
		expect(hasUnsaved()).toBe(true);
		expect((await saveDocuments()).summaries).toEqual([]);
		expect(disk[PATH]).toBe(
			file(
				"title: A # t\nstatus: draft\nsummary: |-\n  Un\n  deux\nx:  [1,  2]",
			),
		);
		// L'espace tapée en dernier n'est pas retirée sous les doigts.
		expect(store().summaries[PATH].text).toBe("Un\ndeux ");
		expect(hasUnsaved()).toBe(false);
		leaveSummary(PATH);
		expect(store().summaries).toEqual({});
		expect(shown()?.summary).toBe("Un\ndeux");
	});

	it("enregistre aussi une saisie faite pendant l'écriture", async () => {
		typeSummary(PATH, "Un");
		const saving = autoSaveDocuments();
		await new Promise((resolve) => setTimeout(resolve, 2));
		typeSummary(PATH, "Un deux");
		await saving;
		await autoSaveDocuments();
		expect(summary()).toBe("Un deux");
		expect(hasUnsaved()).toBe(false);
	});

	it("garde les deux versions s'il a changé ailleurs", async () => {
		typeSummary(PATH, "À moi");
		disk[PATH] = file("summary: Ailleurs");
		const problem = { path: PATH, reason: "conflict" };
		expect((await autoSaveDocuments()).summaries).toEqual([
			{ ...problem, isNew: true },
		]);
		expect((await autoSaveDocuments()).summaries).toEqual([
			{ ...problem, isNew: false },
		]);
		typeSummary(PATH, "À moi !");
		expect(store().summaries[PATH].conflict).toBe("Ailleurs");
		expect(disk[PATH]).toBe(file("summary: Ailleurs"));

		keepTypedSummary(PATH);
		await autoSaveDocuments();
		expect(summary()).toBe("À moi !");
	});

	it("reprend la version du fichier", async () => {
		typeSummary(PATH, "À moi");
		disk[PATH] = file("summary: Ailleurs");
		await autoSaveDocuments();
		takeDiskSummary(PATH);
		await autoSaveDocuments();
		expect(shown()?.summary).toBe("Ailleurs");
		expect(disk[PATH]).toBe(file("summary: Ailleurs"));
	});

	it("repose la question si le fichier a encore changé", async () => {
		typeSummary(PATH, "À moi");
		disk[PATH] = file("summary: Un");
		await autoSaveDocuments();
		keepTypedSummary(PATH);
		disk[PATH] = file("summary: Deux");
		await autoSaveDocuments();
		expect(store().summaries[PATH]).toMatchObject({
			text: "À moi",
			conflict: "Deux",
		});
	});

	it("est gardé si l'en-tête est devenu invalide", async () => {
		typeSummary(PATH, "À moi");
		disk[PATH] = file("title: [");
		expect((await saveDocuments()).summaries).toEqual([
			{ path: PATH, reason: "failed", isNew: true },
		]);
		expect(disk[PATH]).toBe(file("title: ["));
		expect(hasUnsaved()).toBe(true);
		// Un document dont le résumé serait perdu n'est pas supprimé.
		expect(await enqueue(() => saveBeforeTrash("books/b"))).toBe(false);
	});

	it("déclenche l'enregistrement automatique", async () => {
		vi.useFakeTimers();
		const save = vi.fn(async () => true);
		const stop = startAutoSave(save);
		typeSummary(PATH, "Un");
		await vi.advanceTimersByTimeAsync(2_000);
		stop();
		vi.useRealTimers();
		expect(save).toHaveBeenCalledOnce();
	});
});

it("enregistrer le texte ne reformate pas un long résumé", async () => {
	const long = "Une phrase assez longue pour dépasser la limite. ".repeat(4);
	disk[PATH] = file("title: A", "\nDépart.\n");
	store().setDocument(PATH, {
		doc: node("Suite."),
		saved: node("Départ."),
		opened: node("Départ."),
	});
	typeSummary(PATH, long);
	await saveDocuments();
	expect(disk[PATH]).toBe(
		file(`title: A\nsummary: ${long.trim()}`, "\nSuite.\n"),
	);
});
