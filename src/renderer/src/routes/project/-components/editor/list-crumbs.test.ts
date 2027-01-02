import { documentTitle } from "@shared/markdown";
import { describe, expect, it } from "vitest";

import { listCrumbs } from "@/routes/project/-components/editor/list-crumbs";
import type { Book, ManuscriptNode } from "@/routes/project/-hooks/use-books";
import type { NoteCategory } from "@/routes/project/-hooks/use-notes";

const node = (
	id: string,
	title: string,
	children: ManuscriptNode[] = [],
): ManuscriptNode => ({
	id,
	filePath: `books/b1/${id}.md`,
	title,
	type: "scene",
	labels: [],
	missing: false,
	body: "",
	children,
});

const book = (name: string, changes: Partial<Book> = {}): Book => ({
	name,
	title: `Titre de ${name}`,
	nodes: [],
	trash: [],
	unclassified: [],
	listed: true,
	missing: false,
	invalid: false,
	...changes,
});

const b1 = book("b1", {
	nodes: [
		node("p1", "Partie", [
			node("c1", "Chapitre 1"),
			node("c2", "Chapitre 2", [node("s1", "Scène")]),
		]),
	],
	trash: [node("t1", "Jeté", [node("t2", "Scène jetée")])],
});

const noteCategories: NoteCategory[] = [
	{ name: "characters", title: "Personnages", notes: [] },
];

/** Fil d'Ariane tel qu'il est affiché. */
function show(path: string, books: Book[], title = documentTitle(path)) {
	return listCrumbs({ path, title }, { title: "Projet", books, noteCategories })
		.map(({ title }) => title)
		.join(" > ");
}

describe("fil d'Ariane", () => {
	it.each([
		["books/b1/p1.md", "Projet > Partie"],
		["books/b1/c1.md", "Projet > Partie > Chapitre 1"],
		["books/b1/s1.md", "Projet > Partie > Chapitre 2 > Scène"],
		["books/b1/t2.md", "Projet > Jeté > Scène jetée"],
	])("donne les ancêtres de %s dans la structure", (path, expected) => {
		expect(show(path, [b1])).toBe(expected);
	});

	it("donne le tome du document si le projet en a plusieurs", () => {
		const books = [book("b2"), b1];
		expect(show("books/b1/c1.md", books)).toBe(
			"Projet > Titre de b1 > Partie > Chapitre 1",
		);
		// Même identifiant dans un autre tome.
		expect(show("books/b2/c1.md", books, "Autre")).toBe(
			"Projet > Titre de b2 > Autre",
		);
	});

	it.each([
		["non classé", [b1], "Projet > Perdu"],
		["tome invalide", [book("b1", { invalid: true })], "Projet > Perdu"],
		["tomes pas encore lus", [], "Projet > Perdu"],
		["tome inconnu", [book("b2"), book("b3")], "Projet > b1 > Perdu"],
	])("garde un document hors de la structure : %s", (_, books, expected) => {
		expect(show("books/b1/perdu.md", books, "Perdu")).toBe(expected);
	});

	it.each([
		["notes/characters/hero.md", "Projet > Personnages > Héros"],
		["notes/places/hero.md", "Projet > places > Héros"],
		["notes/hero.md", "Projet > Héros"],
	])("donne la catégorie de %s", (path, expected) => {
		expect(show(path, [b1, book("b2")], "Héros")).toBe(expected);
	});

	it("donne le chemin de chaque élément", () => {
		const document = { path: "books/b1/s1.md", title: "Scène" };
		const project = { title: "Projet", books: [b1, book("b2")] };
		expect(
			listCrumbs(document, { ...project, noteCategories }).map(
				({ path }) => path,
			),
		).toEqual([
			"",
			"books/b1",
			"books/b1/p1.md",
			"books/b1/c2.md",
			"books/b1/s1.md",
		]);
	});
});
