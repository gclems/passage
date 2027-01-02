import { afterEach, beforeEach, expect, it, vi } from "vitest";

import { previewBook } from "@/routes/project/-hooks/preview-book";
import {
	type SaveResult,
	saveDocuments,
} from "@/routes/project/-hooks/save-documents";

vi.mock("@/routes/project/-hooks/save-documents", () => ({
	saveDocuments: vi.fn(),
}));

const request = { book: "b", format: "epub" as const };
const done = { status: "done", document: {}, missing: [] };
const readPreview = vi.fn();

const saved = (result: Partial<SaveResult> = {}): SaveResult => ({
	failed: [],
	newlyFailed: [],
	conflicts: [],
	summaries: [],
	...result,
});
const run = (signal = new AbortController().signal) =>
	previewBook(request, signal);

beforeEach(() => {
	readPreview.mockReset().mockResolvedValue(done);
	vi.mocked(saveDocuments).mockResolvedValue(saved());
	vi.stubGlobal("window", { api: { exporter: { preview: readPreview } } });
});

afterEach(() => vi.unstubAllGlobals());

it("lit le tome une fois les textes enregistrés", async () => {
	expect(await run()).toBe(done);
	expect(saveDocuments).toHaveBeenCalled();
	expect(readPreview).toHaveBeenCalledWith(request);
});

it("ignore une réponse arrivée après une autre demande", async () => {
	const controller = new AbortController();
	readPreview.mockImplementation(async () => {
		controller.abort();
		return done;
	});
	expect(await run(controller.signal)).toBeNull();

	// Abandonnée pendant l'enregistrement : rien n'est même lu.
	readPreview.mockClear();
	expect(await run(controller.signal)).toBeNull();
	expect(readPreview).not.toHaveBeenCalled();
});

it("ne montre pas un tome dont un texte n'est pas à jour", async () => {
	vi.mocked(saveDocuments).mockResolvedValue(
		saved({ conflicts: ["books/b/a.md"] }),
	);
	expect(await run()).toEqual({ status: "conflict" });
	vi.mocked(saveDocuments).mockResolvedValue(
		saved({ failed: ["books/b/a.md", "notes/x/n.md"] }),
	);
	expect(await run()).toEqual({
		status: "saveFailed",
		files: ["books/b/a.md"],
	});
	expect(readPreview).not.toHaveBeenCalled();
});

it("transforme un rejet en erreur", async () => {
	vi.spyOn(console, "error").mockImplementation(() => undefined);
	readPreview.mockRejectedValue(new Error("IPC"));
	expect(await run()).toEqual({ status: "error", code: "unknown" });
});
