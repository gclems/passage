import {
	existsSync,
	mkdirSync,
	mkdtempSync,
	readdirSync,
	readFileSync,
	rmSync,
	writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";

import { projectFsErrorCode } from "@shared/project-fs-error";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

import {
	type BookProject,
	createBook,
	deleteBook,
	moveBook,
	unlistBook,
} from "./books";
import { listDirectory } from "./list-directory";

const CONFIG = "format: 1\ntitle: T # a\nbooks:\n  - b1\n  - perdu\n";

let project: BookProject;

const path = (name: string) => join(project.root, name);
const read = (name: string) => readFileSync(path(name), "utf8");
const write = (name: string, content: string) => {
	mkdirSync(dirname(path(name)), { recursive: true });
	writeFileSync(path(name), content);
};
const code = (promise: Promise<unknown>) =>
	promise.then(() => "ok", projectFsErrorCode);
const trash = vi.fn(async (target: string) => {
	rmSync(target, { recursive: true });
});

beforeEach(() => {
	vi.spyOn(console, "error").mockImplementation(() => undefined);
	const root = mkdtempSync(join(tmpdir(), "passage-books-"));
	project = {
		root,
		file: join(root, "roman.passage"),
		readFolders: async () =>
			readdirSync(join(root, "books")).map((name) => ({
				name,
				hasFiles: true,
			})),
	};
	write("roman.passage", CONFIG);
	write("books/b1/manuscript.yaml", "title: Un\n");
	write("books/b1/a.md", "a");
	trash.mockClear();
});

afterEach(() => {
	vi.restoreAllMocks();
	rmSync(project.root, { recursive: true, force: true });
});

it("crée un tome au nom de dossier sûr, et l'ajoute à la fin", async () => {
	expect(await createBook(project, "Été : l'île #2")).toBe("ete-l-ile-2");
	expect(read("books/ete-l-ile-2/manuscript.yaml")).toBe(
		'title: "Été : l\'île #2"\nstory: []\ntrash: []\n',
	);
	expect(read("roman.passage")).toBe(`${CONFIG}  - ete-l-ile-2\n`);

	expect(await createBook(project, "CON")).toBe("con-2");
	expect(await createBook(project, "B1")).toBe("b1-2");
	// Listé mais introuvable : son dossier pourrait revenir.
	expect(await createBook(project, "Perdu")).toBe("perdu-2");
	expect(await createBook(project, "…")).toBe("book");
});

it("crée le premier tome d'un projet qui n'en a pas", async () => {
	rmSync(path("books"), { recursive: true });
	write("roman.passage", "title: T\nlanguage: fr\nstatuses: [a]\n");
	await createBook(project, "Un");
	expect(read("roman.passage")).toBe(
		"title: T\nlanguage: fr\nbooks:\n  - un\nstatuses: [a]\n",
	);
});

it("ne touche à rien si le fichier .passage est invalide", async () => {
	write("roman.passage", "books: [");
	expect(await code(createBook(project, "Deux"))).toBe("invalidConfig");
	expect(await code(moveBook(project, "b1", { place: "up" }))).toBe(
		"invalidConfig",
	);
	const expected = await listDirectory(path("books/b1"));
	expect(await code(deleteBook(project, "b1", expected, trash))).toBe(
		"invalidConfig",
	);
	expect(trash).not.toHaveBeenCalled();
	expect(readdirSync(path("books"))).toEqual(["b1"]);
	expect(read("roman.passage")).toBe("books: [");
});

it("déplace un tome dans la version du disque", async () => {
	await createBook(project, "Deux");
	write("roman.passage", read("roman.passage").replace("title: T", "title: N"));
	await moveBook(project, "deux", { place: "before", name: "b1" });
	expect(read("roman.passage")).toBe(
		"format: 1\ntitle: N # a\nbooks:\n  - deux\n  - b1\n  - perdu\n",
	);
	expect(await code(moveBook(project, "x", { place: "up" }))).toBe("notFound");
});

it("supprime un tome par la corbeille, puis de la liste", async () => {
	const expected = await listDirectory(path("books/b1"));
	await deleteBook(project, "b1", expected, trash);
	expect(trash).toHaveBeenCalledWith(path("books/b1"));
	expect(read("roman.passage")).toBe(CONFIG.replace("  - b1\n", ""));
});

it("ne supprime ni ne retire rien si la corbeille échoue", async () => {
	const expected = await listDirectory(path("books/b1"));
	const failing = async () => {
		throw new Error("corbeille indisponible");
	};
	expect(await code(deleteBook(project, "b1", expected, failing))).toBe(
		"unknown",
	);
	expect(read("books/b1/a.md")).toBe("a");
	expect(read("roman.passage")).toBe(CONFIG);
});

it("ne supprime pas un tome dont le contenu a changé", async () => {
	const expected = await listDirectory(path("books/b1"));
	write("books/b1/nouveau.md", "n");
	expect(await code(deleteBook(project, "b1", expected, trash))).toBe(
		"contentChanged",
	);
	expect(await code(deleteBook(project, "..", [], trash))).toBe("notFound");
	expect(trash).not.toHaveBeenCalled();
});

it("ne retire de la liste qu'un tome introuvable", async () => {
	await unlistBook(project, "b1");
	expect(read("roman.passage")).toBe(CONFIG);
	await unlistBook(project, "perdu");
	expect(read("roman.passage")).toBe(CONFIG.replace("  - perdu\n", ""));
	expect(existsSync(path("books/b1"))).toBe(true);
});

it("supprime et retire un tome au nom fait de chiffres", async () => {
	write("roman.passage", "books:\n  - 01\n  - 02\n  - 1.10\n");
	write("books/01/a.md", "a");
	await deleteBook(project, "01", await listDirectory(path("books/01")), trash);
	expect(read("roman.passage")).toBe("books:\n  - 02\n  - 1.10\n");
	await unlistBook(project, "1.10");
	expect(read("roman.passage")).toBe("books:\n  - 02\n");
});

it("refuse de créer un tome si books n'est pas une liste", async () => {
	write("roman.passage", "books: {a: 1}\n");
	expect(await code(createBook(project, "Deux"))).toBe("invalidConfig");
	expect(read("roman.passage")).toBe("books: {a: 1}\n");
	expect(readdirSync(path("books"))).toEqual(["b1"]);
});
