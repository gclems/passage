import { createElement } from "react";

import type { Block, Inline, PandocDocument } from "@shared/pandoc-document";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { paginate } from "@/routes/project/-components/preview/paginate";
import { PreviewPages } from "@/routes/project/-components/preview/preview-pages";
import type { ExportFormat } from "@/routes/project/-hooks/export-book";

const str = (c: string): Inline => ({ t: "Str", c });
const para = (...c: Inline[]): Block => ({ t: "Para", c });
const note = (text: string): Inline => ({ t: "Note", c: [para(str(text))] });
let headings = 0;
const header = (level: number, text: string): Block => ({
	t: "Header",
	c: [level, [`section-${++headings}`, [], []], [str(text)]],
});

const toDocument = (blocks: Block[]): PandocDocument => ({
	"pandoc-api-version": [1, 24],
	meta: {
		title: { t: "MetaInlines", c: [str("Le"), { t: "Space" }, str("Tome")] },
		author: { t: "MetaList", c: [{ t: "MetaInlines", c: [str("Ana")] }] },
		lang: { t: "MetaString", c: "fr" },
	},
	blocks,
});

/** Première lettre de chaque bloc des pages : « H » titre, « P » paragraphe. */
const outline = (blocks: Block[], format: ExportFormat) =>
	paginate(toDocument(blocks), format).pages.map(({ blocks }) =>
		blocks.map(({ t }) => t[0]).join(""),
	);

const render = (blocks: Block[], format: ExportFormat = "docx") =>
	renderToStaticMarkup(
		createElement(PreviewPages, {
			preview: paginate(toDocument(blocks), format),
			format,
		}),
	);

describe("pages", () => {
	const blocks = [
		para(str("avant")),
		header(1, "Partie"),
		header(2, "Chapitre"),
		para(str("a")),
		header(3, "Sous-chapitre"),
		para(str("b")),
	];

	it("change de feuille aux titres de niveau 1 et 2 pour Word", () => {
		expect(outline(blocks, "docx")).toEqual(["P", "H", "HPHP"]);
	});

	it("donne une page à chaque titre, et une au titre du tome, pour l'EPUB", () => {
		expect(outline(blocks, "epub")).toEqual(["", "HP", "H", "HP", "HP"]);
	});

	it("commence le texte d'un EPUB par le titre du tome, à défaut d'un autre", () => {
		const added = { id: "book", level: 1, title: "Le Tome" };
		const titles = (blocks: Block[], format: ExportFormat) =>
			paginate(toDocument(blocks), format).headings;
		expect(titles([para(str("a"))], "epub")).toEqual([added]);
		expect(titles([header(2, "Chapitre")], "epub")).toMatchObject([
			added,
			{ level: 2 },
		]);
		expect(titles([header(1, "Un")], "epub")).toMatchObject([{ title: "Un" }]);
		expect(titles([para(str("a"))], "docx")).toEqual([]);
	});

	it("garde la page de titre d'un tome sans texte", () => {
		expect(outline([], "docx")).toEqual([""]);
		expect(outline([], "epub")).toEqual(["", "H"]);
	});

	it("numérote les notes à la suite pour Word, par page pour l'EPUB", () => {
		const notes = [
			header(1, "Un"),
			para(note("n1"), { t: "Emph", c: [note("n2")] }),
			header(1, "Deux"),
			{ t: "BlockQuote", c: [para(note("n3"))] } satisfies Block,
		];
		const numbers = (format: ExportFormat) =>
			paginate(toDocument(notes), format).pages.map(({ notes }) =>
				notes.map(({ number }) => number),
			);
		expect(numbers("docx")).toEqual([[], [1, 2], [3]]);
		expect(numbers("epub")).toEqual([[], [1, 2], [1]]);
	});

	it("donne titre, auteurs, langue et sommaire", () => {
		const preview = paginate(toDocument([header(2, "Chapitre")]), "docx");
		expect(preview).toMatchObject({
			title: "Le Tome",
			authors: ["Ana"],
			language: "fr",
			headings: [{ id: `section-${headings}`, level: 2, title: "Chapitre" }],
		});
	});
});

describe("rendu", () => {
	it("dessine les mises en forme, en gardant les espaces", () => {
		const html = render([
			para(
				str("a"),
				{ t: "Space" },
				{ t: "Strong", c: [{ t: "Emph", c: [str("b")] }] },
				{ t: "LineBreak" },
				{ t: "SmallCaps", c: [str("c")] },
			),
			{ t: "BlockQuote", c: [para(str("d"))] },
		]);
		expect(html).toContain(
			'<p>a <strong><em>b</em></strong><br/><span class="preview-small-caps">c</span></p>',
		);
		expect(html).toContain("<blockquote><p>d</p></blockquote>");
		expect(html).toContain('lang="fr"');
	});

	it("dessine le séparateur de chaque format", () => {
		expect(render([{ t: "HorizontalRule" }], "epub")).toContain("<hr/>");
		expect(
			render([{ t: "Div", c: [["", [], []], [para(str("* * *"))]] }]),
		).toContain('<div class="preview-scene-break"><p>* * *</p></div>');
	});

	it("met la note en fin de page, avec le numéro de son appel", () => {
		const html = render([para(str("a"), note("texte"))]);
		expect(html).toContain("<p>a<sup>1</sup></p>");
		expect(html).toMatch(
			/<footer.*<sup>1<\/sup><div><p>texte<\/p><\/div>.*<\/footer>/,
		);
	});

	it("n'interprète jamais le texte comme du HTML", () => {
		const html = render([para(str("<img src=x onerror=alert(1)>"))]);
		expect(html).not.toContain("<img");
		expect(html).toContain("&lt;img");
	});
});
