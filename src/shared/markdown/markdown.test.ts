import { describe, expect, it } from "vitest";

import {
	docToMarkdown,
	markdownToDoc,
	type PmNode,
	parseMarkdown,
	stringifyMarkdown,
} from ".";
import { sentenceBreaks, sentenceRanges } from "./sentences";

const text = (value: string, ...marks: string[]): PmNode => ({
	type: "text",
	text: value,
	...(marks.length > 0 && { marks: marks.map((type) => ({ type })) }),
});
const br: PmNode = { type: "hardBreak" };
const p = (...content: PmNode[]): PmNode => ({ type: "paragraph", content });
const doc = (...content: PmNode[]): PmNode => ({ type: "doc", content });

function split(value: string): string[] {
	const lines: string[] = [];
	let from = 0;
	for (const { start, end } of sentenceBreaks(value)) {
		lines.push(value.slice(from, start));
		from = end;
	}
	return [...lines, value.slice(from)];
}

describe("découpage en phrases", () => {
	it.each([
		[["Il pleut.", "Elle sort !", "Pourquoi ?", "Bah…", "Voilà."]],
		[["« Viens\u202F! » dit-il."]],
		[["« Viens\u00A0!\u00A0»", "Elle vint."]],
		[["Quoi ?! — cria-t-elle."]],
		[["Quoi ?!", "— Rien."]],
		[["M. Dupont et Mme. Roy virent le Dr. Paul.", "Puis rien."]],
		[["J. R. R. Tolkien, né en 1892.", "Un auteur."]],
		[["En 300 av. J.-C. Rome existait."]],
		[["Le prix est de 3.50 euros.", "Cher."]],
		[["(Il mentait.)", "Elle le savait."]],
		[["Fin.\u00A0Suite insécable."]],
		[["Je… je ne sais pas."]],
		[["Fin.", "Élodie partit.", "À demain."]],
	])("%j", (sentences) => {
		expect(split(sentences.join(" "))).toEqual(sentences);
	});
});

describe("phrases d'un texte", () => {
	it.each([
		["  Un.  Deux ! ", ["Un.", "Deux !"]],
		["Sans point", ["Sans point"]],
		["   ", []],
		["", []],
	])("%j", (value, expected) => {
		expect(
			sentenceRanges(value).map(({ start, end }) => value.slice(start, end)),
		).toEqual(expected);
	});
});

describe("Markdown canonique", () => {
	it.each([
		["phrases", "Il pleut.\nElle sort.\n\nAutre paragraphe.\n"],
		["mises en forme", "Du **gras**, de l'*italique* et ***les deux***.\n"],
		["phrases en italique", "*Il pleut.\nElle sort.*\nFin.\n"],
		["saut de ligne", "Un vers\\\nun autre.\n"],
		["séparateur", "Avant.\n\n* * *\n\nAprès.\n"],
		["citation", "> Il pleut.\n> Elle sort.\n>\n> Fin.\n"],
		["typographie", "«\u00A0Quoi\u202F?\u00A0» — oui…\n"],
		["phrase qui ressemble à une liste", "Il dit. - Non.\nBon. 1. oui.\n"],
	])("%s : relu et réécrit à l'identique", (_name, markdown) => {
		expect(docToMarkdown(markdownToDoc(markdown))).toBe(markdown);
	});

	it.each([
		["espace finale", doc(p(text("Fin. "))), "Fin.\n"],
		["espace initiale", doc(p(text("  Début"))), "Début\n"],
		["espace finale en gras", doc(p(text("Fin ", "bold"))), "**Fin**\n"],
		[
			"espaces autour d'un saut de ligne",
			doc(p(text("a "), br, text(" b"))),
			"a\\\nb\n",
		],
		["saut de ligne final", doc(p(text("a"), br)), "a\n"],
		[
			"saut de ligne en bordure de gras",
			doc(
				p(text("a", "bold"), { ...br, marks: [{ type: "bold" }] }, text("b")),
			),
			"**a**\\\nb\n",
		],
		["paragraphe vide", doc(p(), p(text(" ")), p(text("a"))), "a\n"],
		["espaces multiples", doc(p(text("Un.   Deux."))), "Un.\nDeux.\n"],
		[
			"coupure entre deux mises en forme",
			doc(p(text("Un.", "italic"), text(" Deux."))),
			"*Un.*\nDeux.\n",
		],
		[
			"espace finale dans la mise en forme",
			doc(p(text("Un. ", "italic"), text("Deux."))),
			"*Un.*\nDeux.\n",
		],
	])("%s", (_name, input, expected) => {
		expect(docToMarkdown(input)).toBe(expected);
	});

	it("garde les lignes d'une syntaxe non prise en charge", () => {
		const once = docToMarkdown(markdownToDoc("- a\n- b\n"));
		expect(once).toBe("\\- a\\\n\\- b\n");
		expect(docToMarkdown(markdownToDoc(once))).toBe(once);
	});

	it("lit les fins de ligne Windows", () => {
		expect(markdownToDoc("Un.\r\nDeux.\r\n")).toEqual(
			doc(p(text("Un. Deux."))),
		);
	});
});

describe("aller-retour sur des documents aléatoires", () => {
	// Tirage à graine fixe : un échec se reproduit.
	function random(seed: number) {
		let state = seed;
		return (max: number) => {
			state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
			return Math.floor((state / 2 ** 32) * max);
		};
	}
	const WORDS =
		"Il|pleut|M.|Dr.|fin.|quoi !|« Viens ! »|— oui|l'|été|1. |- |#|>|*|_|[a]|&amp;|<b>|\\|`x`|===|+|…|\u00A0| |  |É.|(non.)|!|https://a.fr".split(
			"|",
		);
	const MARKS = [[], [], [], ["bold"], ["italic"], ["bold", "italic"]];

	function randomDoc(seed: number): PmNode {
		const pick = random(seed);
		const inline = () => {
			if (pick(8) === 0) return br;
			const words = Array.from(
				{ length: 1 + pick(5) },
				() => WORDS[pick(WORDS.length)],
			);
			return text(
				words.join(pick(4) === 0 ? "" : " "),
				...MARKS[pick(MARKS.length)],
			);
		};
		const paragraph = () => p(...Array.from({ length: 1 + pick(5) }, inline));
		return doc(
			...Array.from({ length: 1 + pick(3) }, () => {
				const kind = pick(6);
				if (kind === 0) return { type: "horizontalRule" };
				if (kind === 1) {
					return { type: "blockquote", content: [paragraph(), paragraph()] };
				}
				return paragraph();
			}),
		);
	}

	/** Texte et mises en forme caractère par caractère, espaces simplifiées. */
	function visible(node: PmNode): string {
		if (node.type === "hardBreak") return "\n";
		if (node.type === "text") return node.text ?? "";
		return `${(node.content ?? []).map(visible).join("")}\n`;
	}
	const squash = (value: string) =>
		value
			.replace(/ +/g, " ")
			.replace(/ ?\n[ \n]*/g, "\n")
			.trim();

	it("ne perd pas de texte et reste stable", () => {
		for (let seed = 1; seed <= 3000; seed++) {
			const input = randomDoc(seed);
			const markdown = docToMarkdown(input);
			const reread = markdownToDoc(markdown);
			expect(squash(visible(reread)), `graine ${seed}`).toBe(
				squash(visible(input)),
			);
			expect(docToMarkdown(reread), `graine ${seed}`).toBe(markdown);
		}
	});
});

describe("front matter", () => {
	it.each([
		"---\ntitle: A\n---\n\nTexte.\n",
		"---\ntitle: A\n---\n",
		"Texte seul.\n",
	])("%j : relu et réécrit à l'identique", (content) => {
		expect(stringifyMarkdown(parseMarkdown(content))).toBe(content);
	});

	it("sépare le texte par une ligne vide", () => {
		const { meta } = parseMarkdown("---\ntitle: A\n---\n");
		expect(stringifyMarkdown({ meta, body: "Texte.\n" })).toBe(
			"---\ntitle: A\n---\n\nTexte.\n",
		);
	});
});
