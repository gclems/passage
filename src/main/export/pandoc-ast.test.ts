import { markdownToDoc } from "@shared/markdown";
import { describe, expect, it } from "vitest";

import type { ExportFormat } from "../../preload/exporter";
import { bookToPandoc } from "./pandoc-ast";
import type { ExportNode } from "./read-book";

function node(
	title: string | null,
	markdown = "",
	children: ExportNode[] = [],
): ExportNode {
	return {
		title: title ?? "Scène",
		hasHeading: title !== null,
		body: markdownToDoc(markdown),
		children,
	};
}

type Json = { t: string; c?: unknown };

/** Forme courte : « h1 Titre », « p texte », styles entre parenthèses. */
function brief(value: Json): string {
	const all = (list: unknown) => (list as Json[]).map(brief).join("");
	const c = value.c as never[];
	switch (value.t) {
		case "Str":
			return value.c as string;
		case "Space":
			return " ";
		case "LineBreak":
			return "⏎";
		case "Header":
			return `h${c[0]} ${all(c[2])}`;
		case "Para":
			return `p ${all(c)}`;
		case "Div":
			return "***";
		case "HorizontalRule":
			return "---";
		default:
			return `${value.t}(${all(c)})`;
	}
}

function convert(nodes: ExportNode[], format: ExportFormat = "docx") {
	const book = { title: "T", authors: [], language: "fr", nodes };
	const { document, depth } = bookToPandoc(book, "fr", format);
	return { blocks: document.blocks.map(brief), depth };
}

const text = (markdown: string) => convert([node(null, markdown)]).blocks;

describe("structure", () => {
	it("donne aux titres le niveau de leur profondeur, sans compter les scènes", () => {
		const { blocks, depth } = convert([
			node("Prologue", "Avant."),
			node("Partie", "", [
				node("Chapitre", "", [node(null, "Scène.", [node("Dedans")])]),
			]),
		]);
		expect(blocks).toEqual([
			"h1 Prologue",
			"p Avant.",
			"h1 Partie",
			"h2 Chapitre",
			"p Scène.",
			"h3 Dedans",
		]);
		expect(depth).toBe(3);
	});

	it("s'arrête au sixième niveau", () => {
		let nested = node("Fond");
		for (let i = 0; i < 8; i++) nested = node(`N${i}`, "", [nested]);
		expect(convert([nested])).toMatchObject({ depth: 6 });
		expect(convert([nested]).blocks.at(-1)).toBe("h6 Fond");
	});

	it("sépare deux scènes qui se suivent", () => {
		const nodes = [
			node("Un", "Chapeau.", [node(null, "a"), node(null), node(null, "b")]),
			node("Deux", "", [node(null, "c", [node(null, "d")])]),
		];
		const expected = (separator: string) => [
			"h1 Un",
			"p Chapeau.",
			"p a",
			separator,
			"p b",
			"h1 Deux",
			"p c",
			separator,
			"p d",
		];
		expect(convert(nodes).blocks).toEqual(expected("***"));
		expect(convert(nodes, "epub").blocks).toEqual(expected("---"));
	});

	it("ne double pas un séparateur écrit par l'auteur", () => {
		expect(
			convert([
				node(null, "a\n\n* * *"),
				node(null, "b"),
				node(null, "* * *\n\nc"),
			]).blocks,
		).toEqual(["p a", "***", "p b", "***", "p c"]);
	});

	it.each<[ExportFormat, string]>([
		["docx", "***"],
		["epub", "---"],
	])(
		"ne le double pas non plus quand la scène a des notes : %s",
		(format, separator) => {
			expect(
				convert(
					[
						node(null, "a[^1]\n\n* * *\n\n[^1]: n"),
						node(null, "b"),
						node(null, "[^1]: m\n\n* * *\n\nc[^1]"),
					],
					format,
				).blocks,
			).toEqual(["p aNote(p n)", separator, "p b", separator, "p cNote(p m)"]);
		},
	);

	it("écrit titre, langue et auteurs, et un identifiant par titre", () => {
		const { document } = bookToPandoc(
			{
				title: "Le *Titre* $x$",
				authors: ["Ana", "Bob"],
				language: null,
				nodes: [node("a"), node("a")],
			},
			"fr-CA",
			"epub",
		);
		expect(document.meta).toMatchObject({
			title: {
				c: [
					{ t: "Str", c: "Le" },
					{ t: "Space" },
					{ t: "Str", c: "*Titre*" },
					{ t: "Space" },
					{ t: "Str", c: "$x$" },
				],
			},
			lang: { t: "MetaString", c: "fr-CA" },
			author: { c: [{ c: [{ c: "Ana" }] }, { c: [{ c: "Bob" }] }] },
		});
		expect(JSON.stringify(document.blocks)).toMatch(/section-1.*section-2/);
	});
});

describe("texte", () => {
	it("garde mises en forme, citations et sauts de ligne", () => {
		expect(
			text(
				"*a **b*** c\\\nd\n\n> e\n>\n> f\n\n* * *\n\n**[g *h*]{.smallcaps}**",
			),
		).toEqual([
			"p Emph(a )Strong(Emph(b)) c⏎d",
			"BlockQuote(p ep f)",
			"***",
			"p SmallCaps(Strong(g Emph(h)))",
		]);
	});

	it("réduit les références et spans inconnus à leur texte", () => {
		expect(
			text(
				'[La [jeune] *fille*]{ref=chars.alice alias="l’été"} et [x]{.autre}.',
			),
		).toEqual(["p La [jeune] Emph(fille) et x."]);
	});

	it("ne laisse Pandoc rien interpréter ni remplacer", () => {
		const literal = [
			"@nom #1 $x$ H~2~O a^2^ `code` <b>gras</b> &amp; https://a.b",
			"--- -- ... \"droits\" 'simples' « insécables\u00A0» fine\u202F! — …",
			"1. En début de phrase",
			"# pas un titre",
			"| a | b |",
			"::: div",
			"\\newpage [lien](http://a.b) ![img](x.png) {.classe}",
		];
		for (const line of literal) {
			const { document } = bookToPandoc(
				{
					title: line,
					authors: [],
					language: null,
					nodes: [
						{
							title: line,
							hasHeading: true,
							body: {
								type: "doc",
								content: [
									{
										type: "paragraph",
										content: [{ type: "text", text: line }],
									},
								],
							},
							children: [],
						},
					],
				},
				"fr",
				"docx",
			);
			expect(document.blocks.map((block) => brief(block as Json))).toEqual([
				`h1 ${line}`,
				`p ${line}`,
			]);
			// Rien d'autre que du texte et des espaces.
			expect(JSON.stringify(document)).not.toMatch(
				/"t":"(?!Str|Space|Para|Header|MetaInlines|MetaString)/,
			);
		}
	});

	it("retire les caractères interdits en XML", () => {
		expect(text("a\u0001b\uFFFEc")).toEqual(["p abc"]);
	});
});

describe("notes", () => {
	it("ne mélange pas les notes de deux fichiers", () => {
		const source = (name: string) =>
			`${name}[^1] et **${name}2[^b]**.\n\n[^1]: Note *${name}*.\n\n[^b]: Autre ${name}.`;
		expect(
			convert([node(null, source("x")), node(null, source("y"))]).blocks,
		).toEqual([
			"p xNote(p Note Emph(x).) et Strong(x2)Note(p Autre x.).",
			"***",
			"p yNote(p Note Emph(y).) et Strong(y2)Note(p Autre y.).",
		]);
	});

	it("garde visible une note sans appel, un appel sans note ou un double", () => {
		expect(
			text("a[^1] b[^2]\n\n[^1]: un [^1] [^3]\n\n[^1]: deux\n\n[^3]: trois"),
		).toEqual([
			"p aNote(p un [^1] [^3]) b[^2]",
			"p [^1]: deux",
			"p [^3]: trois",
		]);
	});

	it("trouve une note appelée dans une citation ou un span", () => {
		expect(text("> [a[^1]]{.smallcaps} b\n\n[^1]: Un [nom]{ref=c.a}.")).toEqual(
			["BlockQuote(p SmallCaps(a)Note(p Un nom.) b)"],
		);
	});
});
