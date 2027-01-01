import { afterEach, beforeEach, expect, it, vi } from "vitest";

import { exportBook } from "@/routes/project/-hooks/export-book";
import {
	type SaveResult,
	saveDocuments,
} from "@/routes/project/-hooks/save-documents";

vi.mock("@/routes/project/-hooks/save-documents", () => ({
	saveDocuments: vi.fn(),
}));

const request = {
	book: "b",
	format: "docx" as const,
	acceptedMissing: [],
	allowDownload: true,
};
const startExport = vi.fn(async () => ({ status: "done", name: "T.docx" }));

const saved = (result: Partial<SaveResult> = {}): SaveResult => ({
	failed: [],
	newlyFailed: [],
	conflicts: [],
	summaries: [],
	...result,
});
const run = (signal = new AbortController().signal) =>
	exportBook(request, signal);

beforeEach(() => {
	startExport.mockClear();
	vi.mocked(saveDocuments).mockResolvedValue(saved());
	vi.stubGlobal("window", { api: { exporter: { export: startExport } } });
});

afterEach(() => vi.unstubAllGlobals());

it("exporte une fois les textes enregistrés", async () => {
	expect(await run()).toEqual({ status: "done", name: "T.docx" });
	expect(startExport).toHaveBeenCalledWith(request);
});

it("ne lance rien si on l'arrête pendant l'enregistrement", async () => {
	let finish: (result: SaveResult) => void = () => undefined;
	vi.mocked(saveDocuments).mockReturnValue(
		new Promise((resolve) => {
			finish = resolve;
		}),
	);
	const controller = new AbortController();
	const outcome = run(controller.signal);
	controller.abort();
	finish(saved());
	expect(await outcome).toEqual({ status: "cancelled" });
	expect(startExport).not.toHaveBeenCalled();
});

it("n'exporte pas un tome dont un texte n'est pas à jour", async () => {
	vi.mocked(saveDocuments).mockResolvedValue(
		saved({ conflicts: ["books/b/a.md"], failed: ["books/b/c.md"] }),
	);
	expect(await run()).toEqual({ status: "conflict" });
	vi.mocked(saveDocuments).mockResolvedValue(
		saved({ failed: ["notes/x/n.md", "books/b/c.md"] }),
	);
	expect(await run()).toEqual({
		status: "saveFailed",
		files: ["books/b/c.md"],
	});
	expect(startExport).not.toHaveBeenCalled();
});

it("ne s'arrête pas pour un texte hors du tome", async () => {
	vi.mocked(saveDocuments).mockResolvedValue(
		saved({ conflicts: ["books/b2/a.md"], failed: ["notes/x/n.md"] }),
	);
	expect(await run()).toMatchObject({ status: "done" });
});
