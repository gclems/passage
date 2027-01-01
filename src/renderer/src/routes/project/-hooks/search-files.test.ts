import * as markdown from "@shared/markdown";
import type { SearchQuery } from "@shared/text-search";
import { getSchema } from "@tiptap/core";
import { afterEach, describe, expect, it, vi } from "vitest";

import { editorExtensions } from "@/routes/project/-components/editor/extensions";
import {
	adjacentMatch,
	createSearcher,
	listDocuments,
	type SearchedDocument,
	type SearchResults,
} from "@/routes/project/-hooks/search-files";
import type { ManuscriptNode } from "@/routes/project/-hooks/use-books";

const query = (text: string): SearchQuery => ({
	text,
	exact: false,
	wholeWord: false,
});
const file = (filePath: string, body: string | null): SearchedDocument => ({
	filePath,
	title: `Titre ${filePath}`,
	location: [],
	book: "book1",
	body,
});
const schema = getSchema(editorExtensions({ placeholder: "" }));
const openDoc = (body: string) => ({
	doc: schema.nodeFromJSON(markdown.markdownToDoc(body)),
});
const counts = ({ found }: SearchResults) =>
	Object.fromEntries(
		found.map(({ document, titleRanges, matches }) => [
			document.filePath,
			[titleRanges.length, matches.length],
		]),
	);

describe("liste des documents", () => {
	const node = (
		id: string,
		children: ManuscriptNode[] = [],
	): ManuscriptNode => ({
		id,
		filePath: id,
		title: id,
		type: "chapter",
		missing: false,
		body: "",
		children,
	});
	const note = (id: string) => ({ id, filePath: id, title: id, body: "" });
	const book = (name: string, prefix: string, invalid = false) => ({
		name,
		title: name,
		nodes: invalid ? [] : [node(`${prefix}1`, [node(`${prefix}2`)])],
		trash: invalid ? [] : [node(`${prefix}4`)],
		unclassified: invalid ? [] : [note(`${prefix}3`)],
		invalid,
	});
	const { documents, trash } = listDocuments(
		[book("A", "a"), book("B", "b"), book("C", "c", true)],
		[{ name: "lieux", title: "Lieux", notes: [note("n1")] }],
		{ unclassified: "Non classés", trash: "Corbeille", notes: "Notes" },
	);
	const paths = (list: SearchedDocument[]) =>
		list.map(({ title, location }) => [...location, title].join(" > "));

	it("suit l'ordre du manuscrit, corbeille à part", () => {
		expect(paths(documents)).toEqual([
			"A > a1",
			"A > a1 > a2",
			"A > Non classés > a3",
			"B > b1",
			"B > b1 > b2",
			"B > Non classés > b3",
			// Tome illisible : signalé, pas ignoré en silence.
			"C",
			"Notes > Lieux > n1",
		]);
		expect(documents.find(({ title }) => title === "C")?.body).toBeNull();
		expect(paths(trash)).toEqual(["A > Corbeille > a4", "B > Corbeille > b4"]);
	});
});

describe("recherche dans les fichiers", () => {
	afterEach(() => vi.restoreAllMocks());

	it("cherche dans les titres et les textes, l'éditeur d'abord", async () => {
		const search = createSearcher();
		const results = await search(
			[
				file("a", "Un mot, un mot.\n"),
				file("b", "Un mot.\n"),
				file("c", "Rien.\n"),
				file("d", null),
				// Fichier disparu, mais encore ouvert.
				file("e", null),
				{ ...file("f", ""), title: "Le mot" },
			],
			{ b: openDoc("Trois mots, des mots, un mot.\n"), e: openDoc("Mot.\n") },
			query("mot"),
		);
		expect(counts(results)).toEqual({
			a: [0, 2],
			b: [0, 3],
			e: [0, 1],
			f: [1, 0],
		});
		expect(results.unreadable.map(({ filePath }) => filePath)).toEqual(["d"]);
	});

	it("un fichier impossible à analyser n'arrête pas la recherche", async () => {
		vi.spyOn(console, "error").mockReturnValue();
		const { markdownToDoc } = markdown;
		vi.spyOn(markdown, "markdownToDoc").mockImplementation((body) => {
			if (body === "!") throw new Error("illisible");
			return markdownToDoc(body);
		});
		const results = await createSearcher()(
			[file("a", "!"), file("b", "Un mot.\n")],
			{},
			query("mot"),
		);
		expect(counts(results)).toEqual({ b: [0, 1] });
		expect(results.unreadable).toHaveLength(1);
	});

	it("ne relit que les fichiers changés", async () => {
		const parse = vi.spyOn(markdown, "markdownToDoc");
		const search = createSearcher();
		// Saisie vide : lus d'avance.
		expect(
			counts(await search([file("a", "Un."), file("b", "Un.")], {}, query(""))),
		).toEqual({});
		expect(parse).toHaveBeenCalledTimes(2);
		const un = query("un");
		await search([file("a", "Un."), file("b", "Un.")], {}, un);
		expect(parse).toHaveBeenCalledTimes(2);
		expect(
			counts(await search([file("a", "Un."), file("b", "Un, un.")], {}, un)),
		).toEqual({ a: [0, 1], b: [0, 2] });
		expect(parse).toHaveBeenCalledTimes(3);
	});

	it("une recherche dépassée s'arrête, et ne fausse pas la suivante", async () => {
		// Chaque document rend la main à l'interface.
		let now = 0;
		vi.spyOn(performance, "now").mockImplementation(() => {
			now += 100;
			return now;
		});
		const parse = vi.spyOn(markdown, "markdownToDoc");
		const search = createSearcher();
		const first = search(
			[file("a", "Un."), file("b", "Un."), file("c", "Un.")],
			{},
			query("un"),
		);
		const second = search(
			[file("a", "Deux."), file("b", "Deux, deux."), file("c", "Un.")],
			{},
			query("deux"),
		);
		expect(counts(await first)).toEqual({});
		const results = await second;
		expect(counts(results)).toEqual({ a: [0, 1], b: [0, 2] });
		expect(results.query.text).toBe("deux");
		expect(parse).toHaveBeenCalledTimes(3);
	});
});

describe("résultat suivant et précédent", async () => {
	const documents = [
		file("a", "mot mot\n"),
		file("b", "rien\n"),
		file("c", "mot\n"),
	];
	const { found } = await createSearcher()(documents, {}, query("mot"));
	const go = (path: string | null, from: number, to: number, step: 1 | -1) => {
		const next = adjacentMatch(found, documents, { path, from, to }, step);
		return next && [next.document.filePath, next.match.from];
	};

	it.each([
		["a", 1, 1, 1, ["a", 1]],
		["a", 1, 4, 1, ["a", 5]],
		["a", 5, 8, 1, ["c", 1]],
		["c", 1, 4, 1, ["a", 1]],
		["b", 1, 1, 1, ["c", 1]],
		[null, 0, 0, 1, ["a", 1]],
		["a", 5, 8, -1, ["a", 1]],
		["a", 1, 4, -1, ["c", 1]],
		["c", 1, 4, -1, ["a", 5]],
		["b", 1, 1, -1, ["a", 5]],
		[null, 0, 0, -1, ["c", 1]],
	] as const)("%s %i-%i, %i", (path, from, to, step, expected) => {
		expect(go(path, from, to, step)).toEqual(expected);
	});

	it("aucun résultat", () => {
		expect(
			adjacentMatch([], documents, { path: "a", from: 1, to: 1 }, 1),
		).toBeNull();
	});
});
