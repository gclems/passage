import { beforeEach, expect, it, vi } from "vitest";

import { bookToPandoc } from "./pandoc-ast";
import { previewBook } from "./preview";
import { readExportBook } from "./read-book";

let disk: Record<string, string>;

const reader = {
	readConfig: async () => "title: P\nauthors: Ana\nbooks: [b]\n",
	readFile: async (path: string) => {
		if (path in disk) return disk[path];
		throw new Error("ENOENT");
	},
};

beforeEach(() => {
	vi.spyOn(console, "error").mockImplementation(() => undefined);
	disk = {
		"books/b/manuscript.yaml":
			"title: T\nstory:\n  - id: a # Un\n  - id: c # Deux\n",
		"books/b/a.md": "---\ntitle: Un\ntype: scene\n---\n\na[^1]\n\n[^1]: n\n",
		"books/b/c.md": "---\ntitle: Deux\ntype: scene\n---\n\nc\n",
	};
});

it.each(["docx", "epub"] as const)(
	"renvoie le document que l'export donnerait à Pandoc : %s",
	async (format) => {
		const { book } = await readExportBook(reader, "b");
		expect(await previewBook(reader, { book: "b", format }, "fr")).toEqual({
			status: "done",
			document: bookToPandoc(book, "fr", format).document,
			missing: [],
		});
	},
);

it("liste les documents absents sans s'arrêter, même s'ils le sont tous", async () => {
	delete disk["books/b/a.md"];
	expect(
		await previewBook(reader, { book: "b", format: "docx" }, "fr"),
	).toMatchObject({ status: "done", missing: [{ id: "a", title: "Un" }] });
	delete disk["books/b/c.md"];
	expect(
		await previewBook(reader, { book: "b", format: "docx" }, "fr"),
	).toMatchObject({
		status: "done",
		document: { blocks: [] },
		missing: [{ id: "a" }, { id: "c" }],
	});
});

it("refuse un format inconnu", async () => {
	const format = "pdf" as "epub";
	expect(await previewBook(reader, { book: "b", format }, "fr")).toEqual({
		status: "error",
		code: "unknown",
	});
});

it("donne le code d'un tome vide, illisible ou inconnu", async () => {
	const preview = (book: string) =>
		previewBook(reader, { book, format: "epub" }, "fr");
	disk["books/b/manuscript.yaml"] = "title: T\nstory: []\n";
	expect(await preview("b")).toEqual({ status: "error", code: "emptyBook" });
	disk["books/b/manuscript.yaml"] = "title: [";
	expect(await preview("b")).toEqual({
		status: "error",
		code: "invalidProject",
	});
	expect(await preview("../b")).toEqual({
		status: "error",
		code: "invalidProject",
	});
});
