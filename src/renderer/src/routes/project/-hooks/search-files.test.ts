import * as markdown from "@shared/markdown";
import type { SearchQuery } from "@shared/text-search";
import { getSchema } from "@tiptap/core";
import { afterEach, describe, expect, it, vi } from "vitest";

import { editorExtensions } from "@/routes/project/-components/editor/extensions";
import {
	adjacentMatch,
	createSearcher,
	listDocuments,
	resultsState,
	type SearchedDocument,
	type SearchRequest,
	type SearchResults,
} from "@/routes/project/-hooks/search-files";
import type { ManuscriptNode } from "@/routes/project/-hooks/use-books";

const query = (text: string): SearchQuery => ({
	text,
	exact: false,
	wholeWord: false,
});
const request = (
	text: string | SearchQuery,
	options: Partial<SearchRequest> = {},
): SearchRequest => ({
	query: typeof text === "string" ? query(text) : text,
	scope: "project",
	includeTrash: false,
	path: null,
	...options,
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
		labels: [],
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
		unclassified: invalid ? [] : [{ ...note(`${prefix}3`), labels: [] }],
		listed: true,
		missing: false,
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

/** Cherche dans tout un projet sans corbeille. */
const searcher = () => {
	const search = createSearcher();
	return (
		documents: SearchedDocument[],
		openDocs: Parameters<typeof search>[1],
		text: SearchQuery,
	) => search({ documents, trash: [] }, openDocs, request(text));
};

describe("portée", () => {
	afterEach(() => vi.restoreAllMocks());

	const mot = query("mot");
	const project = {
		documents: [file("a", "Un mot.\n"), file("b", "Mot, mot.\n")],
		trash: [file("t", "Un mot.\n")],
	};

	it("choisit les documents, sans relire ceux du projet au retour", async () => {
		const parse = vi.spyOn(markdown, "markdownToDoc");
		const search = createSearcher();
		const found = async (options: Partial<SearchRequest>) =>
			counts(await search(project, {}, request(mot, options)));

		expect(await found({})).toEqual({ a: [0, 1], b: [0, 2] });
		const document = { scope: "document", path: "b" } as const;
		expect(await found(document)).toEqual({ b: [0, 2] });
		expect(await found({ ...document, path: "t" })).toEqual({ t: [0, 1] });
		expect(await found({ ...document, path: null })).toEqual({});
		expect(await found({ includeTrash: true })).toEqual({
			a: [0, 1],
			b: [0, 2],
			t: [0, 1],
		});
		expect(parse).toHaveBeenCalledTimes(3);

		// Un fichier disparu du projet est oublié.
		await search({ documents: [], trash: [] }, {}, request(mot));
		await found({});
		expect(parse).toHaveBeenCalledTimes(5);
	});

	it("reconnaît des résultats qui ne sont plus ceux de la demande", async () => {
		const before = request(mot, { scope: "document", path: "a" });
		const results = await createSearcher()(project, {}, before);
		const state = (options: Partial<SearchRequest>) =>
			resultsState(results, { ...before, ...options });

		expect(state({})).toBe("current");
		expect(state({ query: query("mots") })).toBe("typing");
		expect(state({ scope: "project", path: null })).toBe("outdated");
		expect(state({ includeTrash: true })).toBe("outdated");
		expect(state({ path: "b" })).toBe("outdated");
		expect(state({ query: query("mots"), path: "b" })).toBe("outdated");
	});
});

describe("recherche dans les fichiers", () => {
	afterEach(() => vi.restoreAllMocks());

	it("cherche dans les titres et les textes, l'éditeur d'abord", async () => {
		const search = searcher();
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
		const results = await searcher()(
			[file("a", "!"), file("b", "Un mot.\n")],
			{},
			query("mot"),
		);
		expect(counts(results)).toEqual({ b: [0, 1] });
		expect(results.unreadable).toHaveLength(1);
	});

	it("ne relit que les fichiers changés", async () => {
		const parse = vi.spyOn(markdown, "markdownToDoc");
		const search = searcher();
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
		const search = searcher();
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
		expect(results.request.query.text).toBe("deux");
		expect(parse).toHaveBeenCalledTimes(3);
	});
});

describe("résultat suivant et précédent", async () => {
	const documents = [
		file("a", "mot mot\n"),
		file("b", "rien\n"),
		file("c", "mot\n"),
	];
	const { found } = await searcher()(documents, {}, query("mot"));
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
