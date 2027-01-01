import { beforeEach, expect, it, vi } from "vitest";

import { type ExportNode, readExportBook } from "./read-book";

let disk: Record<string, string>;
let config: string;

const MANUSCRIPT = `title: Tome 1
story:
  - id: p # Partie
    children:
      - id: c # Chapitre
        children:
          - id: s # Scène
  - id: t # Texte
trash:
  - id: x # Jeté
`;
const file = (title: string, type: string) =>
	`---\ntitle: ${title}\ntype: ${type}\n---\n\nTexte de ${title}.\n`;

beforeEach(() => {
	vi.spyOn(console, "error").mockImplementation(() => undefined);
	config = "title: P\nlanguage: fr\nauthors: [Ana, 3, ' ', Bob]\nbooks: [b]\n";
	disk = {
		"books/b/manuscript.yaml": MANUSCRIPT,
		"books/b/p.md": file("Un", "part"),
		"books/b/c.md": file("Deux", "chapter"),
		"books/b/s.md": file("Trois", "scene"),
		"books/b/t.md": file("Quatre", "text"),
		"books/b/x.md": file("Jeté", "scene"),
		"books/b/perdu.md": file("Non classé", "scene"),
	};
});

const read = (name = "b") =>
	readExportBook(
		{
			readConfig: async () => config,
			readFile: async (path) => {
				if (path in disk) return disk[path];
				throw new Error("ENOENT");
			},
		},
		name,
	);

const outline = (nodes: ExportNode[]): unknown[] =>
	nodes.map(({ title, hasHeading, children }) => [
		hasHeading ? title : `(${title})`,
		...outline(children),
	]);

it("lit le manuscrit dans l'ordre, sans corbeille ni non classés", async () => {
	const { book, missing } = await read();
	expect(missing).toEqual([]);
	expect(book).toMatchObject({
		title: "Tome 1",
		authors: ["Ana", "Bob"],
		language: "fr",
	});
	expect(outline(book.nodes)).toEqual([
		["Un", ["Deux", ["(Trois)"]]],
		["Quatre"],
	]);
	expect(JSON.stringify(book)).not.toMatch(/Jeté|Non classé/);
});

it("liste les fichiers absents, dont les enfants prennent la place", async () => {
	delete disk["books/b/c.md"];
	delete disk["books/b/t.md"];
	const { book, missing } = await read();
	expect(missing).toEqual([
		{ id: "c", title: "Chapitre" },
		{ id: "t", title: "Texte" },
	]);
	expect(outline(book.nodes)).toEqual([["Un", ["(Trois)"]]]);
});

it("garde le texte d'un document dont l'en-tête est invalide", async () => {
	disk["books/b/t.md"] = "---\ntitle: [\n---\n\nReste.\n";
	const { book } = await read();
	expect(book.nodes[1].title).toBe("Texte");
	expect(JSON.stringify(book.nodes[1].body)).toContain("Reste.");
});

it("refuse un tome inconnu, vide ou illisible", async () => {
	await expect(read("../b")).rejects.toMatchObject({ code: "invalidProject" });
	disk["books/b/manuscript.yaml"] = "title: T\nstory: []\n";
	await expect(read()).rejects.toMatchObject({ code: "emptyBook" });
	disk["books/b/manuscript.yaml"] = "title: [";
	await expect(read()).rejects.toMatchObject({ code: "invalidProject" });
});

it("accepte un auteur seul, ou aucun", async () => {
	config = "books: [b]\nauthors: Ana B.\n";
	expect((await read()).book).toMatchObject({
		authors: ["Ana B."],
		language: null,
	});
	config = "books: [b]\n";
	expect((await read()).book.authors).toEqual([]);
});
