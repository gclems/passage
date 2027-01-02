import { describe, expect, it } from "vitest";

import { docToMarkdown, markdownToDoc, type PmNode } from "../markdown";
import { type Block, blockRuns, docToBlocks } from "./blocks";
import { compareTexts, type Row, type Segment } from "./index";
import { pairSimilar } from "./pairs";
import { matchSequences } from "./sequences";
import { tokenize } from "./tokens";

/** Une ligne par paragraphe : [-retiré-], {+ajouté+}, ~typographie~, %format%. */
function show(rows: Row[]): string[] {
	return rows.map((row) => {
		if (row.kind === "same") return `= ${row.after.text}`;
		if (row.kind === "removed") return `- ${row.before.text}`;
		if (row.kind === "added") return `+ ${row.after.text}`;
		const text = row.segments.map((segment) => {
			const [before, after] = sides(row, segment);
			if (segment.change === "removed") return `[-${before}-]`;
			if (segment.change === "added") return `{+${after}+}`;
			if (segment.change === "typography") return `~${after}~`;
			return segment.change === "format" ? `%${after}%` : after;
		});
		return `${row.changes.join("+")} ${text.join("")}`;
	});
}

function sides(
	row: Extract<Row, { kind: "changed" }>,
	{ before, after }: Segment,
): [string, string] {
	return [
		before ? row.before.text.slice(before.from, before.to) : "",
		after ? row.after.text.slice(after.from, after.to) : "",
	];
}

const compare = (before: string, after: string) =>
	show(compareTexts(before, after));

/** Inverse de docToBlocks. */
function blocksToDoc(blocks: Block[]): PmNode {
	const doc: PmNode = { type: "doc", content: [] };
	let open = [doc];
	for (const block of blocks) {
		open = open.slice(0, 1 + block.quoteDepth - block.openedQuotes);
		for (let index = 0; index < block.openedQuotes; index++) {
			const quote: PmNode = { type: "blockquote", content: [] };
			open.at(-1)?.content?.push(quote);
			open.push(quote);
		}
		open
			.at(-1)
			?.content?.push(
				block.kind === "sceneBreak"
					? { type: "horizontalRule" }
					: { type: "paragraph", content: toInlines(block) },
			);
	}
	return blocks.length > 0
		? doc
		: { type: "doc", content: [{ type: "paragraph" }] };
}

function toInlines(block: Block): PmNode[] {
	return blockRuns(block).flatMap(({ text, bold, italic }) => {
		const marks = [
			...(bold ? [{ type: "bold" }] : []),
			...(italic ? [{ type: "italic" }] : []),
		];
		return text
			.split(/(\n)/)
			.filter(Boolean)
			.map((text) =>
				text === "\n" ? { type: "hardBreak" } : { type: "text", text, marks },
			);
	});
}

/** Vérifie que les deux textes se retrouvent entiers dans la comparaison. */
function expectComplete(before: string, after: string): void {
	const rows = compareTexts(before, after);
	for (const [side, source] of [
		["before", before],
		["after", after],
	] as const) {
		const blocks = rows.flatMap((row) => row[side] ?? []);
		const doc = markdownToDoc(source);
		expect(blocks).toEqual(docToBlocks(doc));
		expect(docToMarkdown(blocksToDoc(blocks))).toBe(docToMarkdown(doc));
		for (const row of rows) {
			if (row.kind !== "changed") continue;
			// Bout à bout, sans trou ni recouvrement.
			const spans = row.segments.flatMap((segment) => segment[side] ?? []);
			let end = 0;
			for (const { from, to } of spans) {
				expect(from).toBe(end);
				expect(to).toBeGreaterThan(from);
				end = to;
			}
			expect(end).toBe(row[side].text.length);
		}
	}
	for (const row of rows) {
		if (row.kind === "same") {
			expect(row.before.text).toBe(row.after.text);
			expect(row.before.marks).toEqual(row.after.marks);
			expect(row.before.quoteDepth).toBe(row.after.quoteDepth);
			expect(row.before.openedQuotes).toBe(row.after.openedQuotes);
		}
		if (row.kind !== "changed") continue;
		for (const segment of row.segments) {
			if (segment.change !== "same") continue;
			const [a, b] = sides(row, segment);
			expect(a).toBe(b);
		}
	}
}

/** Nombres aléatoires reproductibles. */
function createRandom(seed: number) {
	let state = seed;
	const next = () => {
		state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
		return state / 2 ** 32;
	};
	const below = (max: number) => Math.floor(next() * max);
	return { below, pick: <T>(items: T[]): T => items[below(items.length)] };
}

describe("tokenize", () => {
	const words = (text: string) =>
		tokenize(text).map(({ from, to }) => text.slice(from, to));

	it.each([
		["L’ami d'Éloïse", ["L’", "ami", " ", "d'", "Éloïse"]],
		["jusqu’à lorsqu'il", ["jusqu’", "à", " ", "lorsqu'", "il"]],
		["aujourd’hui, quelqu'un", ["aujourd’hui", ",", " ", "quelqu'un"]],
		["c’est-à-dire peut-être", ["c’", "est-à-dire", " ", "peut-être"]],
		[
			"— Non… dit-il\u202F!",
			["—", " ", "Non", "…", " ", "dit-il", "\u202F", "!"],
		],
		["«\u00A0Oui\u00A0»", ["«", "\u00A0", "Oui", "\u00A0", "»"]],
		[
			"10\u202F000 et 3,5.",
			["10", "\u202F", "000", " ", "et", " ", "3,5", "."],
		],
		["e\u0301te\u0301 cœur", ["e\u0301te\u0301", " ", "cœur"]],
		["don't 'là'", ["don't", " ", "'", "là", "'"]],
		["a\nb 👩‍🚀!", ["a", "\n", "b", " ", "👩‍", "🚀", "!"]],
	])("découpe %j", (text, expected) => {
		expect(words(text)).toEqual(expected);
	});
});

describe("compareTexts", () => {
	it("montre les mots changés dans un paragraphe retouché", () => {
		expect(
			compare(
				"Avant.\n\nAlice ferma la porte à clef.\n\nAprès.\n",
				"Avant.\n\nAlice ouvrit la porte à clef, doucement.\n\nAprès.\n",
			),
		).toEqual([
			"= Avant.",
			"text Alice [-ferma-]{+ouvrit+} la porte à clef{+, doucement+}.",
			"= Après.",
		]);
	});

	it("réunit les mots remplacés qui se suivent", () => {
		expect(
			compare("Il vit un grand chat ici.", "Il vit un petit chien ici."),
		).toEqual(["text Il vit un [-grand chat-]{+petit chien+} ici."]);
	});

	it("ne mélange pas deux paragraphes sans rapport", () => {
		expect(
			compare("Un.\n\nLa nuit tombait sur la ville.", "Un.\n\nBob rit."),
		).toEqual(["= Un.", "- La nuit tombait sur la ville.", "+ Bob rit."]);
	});

	it("retrouve un paragraphe retouché parmi des ajouts", () => {
		expect(
			compare(
				"Le vieux marin regardait la mer.",
				"Tout neuf.\n\nLe vieux marin regardait la mer grise.\n\nEncore.",
			),
		).toEqual([
			"+ Tout neuf.",
			"text Le vieux marin regardait la mer{+ grise+}.",
			"+ Encore.",
		]);
	});

	it("ne tient pas compte de la mise en forme du fichier", () => {
		expect(compare("Un. Deux.\n", "Un.\r\nDeux.\r\n\r\n")).toEqual([
			"= Un. Deux.",
		]);
	});

	it.each([
		["espace insécable", "Oui !", "Oui\u202F!", "typography Oui~\u202F~!"],
		["apostrophe", "C'est l'été", "C’est l’été", "typography ~C’~est ~l’~été"],
		["accent", "e\u0301té", "été", "typography ~été~"],
		[
			"trait d'union",
			"peut-être",
			"peut\u2011être",
			"typography ~peut\u2011être~",
		],
		["points", "Non...", "Non…", "typography Non~…~"],
		["césure", "maison", "mai\u00ADson", "typography ~mai\u00ADson~"],
		["nombre", "10 000 pas", "10\u202F000 pas", "typography 10~\u202F~000 pas"],
		[
			"trait d'union entouré",
			"peut-être",
			"peut-\u2060être",
			"typography [-peut-être-]{+peut-\u2060être+}",
		],
		["isolé", "Un. Deux", "Un. \u2060Deux", "typography Un. {+\u2060+}Deux"],
	])("signale un changement invisible : %s", (_, before, after, expected) => {
		expect(compare(before, after)).toEqual([expected]);
	});

	it("signale le gras, l'italique et les citations", () => {
		expect(compare("Un mot fort.", "Un *mot* fort.")).toEqual([
			"format Un %mot% fort.",
		]);
		expect(compare("Une lettre.", "> Une lettre.")).toEqual([
			"quote Une lettre.",
		]);
	});

	it("signale des citations réunies ou séparées", () => {
		const two = "Un.\n\n> A\n\n> B";
		const one = "Un!\n\n> A\n>\n> B";
		expect(compare(two, one).slice(1)).toEqual(["= A", "quote B"]);
		expect(compare(one, two).slice(1)).toEqual(["= A", "quote B"]);
	});

	it("compare séparateurs de scène et sauts de ligne", () => {
		expect(compare("Un.\n\n* * *\n\nDeux.", "Un.\n\nDeux.")).toEqual([
			"= Un.",
			"- ",
			"= Deux.",
		]);
		expect(compare("Un vers\\\nou deux", "Un vers ou deux")).toEqual([
			"text Un vers[-\n-]{+ +}ou deux",
		]);
	});

	it("compare avec un texte vide", () => {
		expect(compare("", "")).toEqual([]);
		expect(compare("", "Un.\n\nDeux.")).toEqual(["+ Un.", "+ Deux."]);
		expect(compare("Un.", "\n")).toEqual(["- Un."]);
	});

	it("redonne exactement les deux textes, au hasard", () => {
		const { below, pick } = createRandom(19);
		const pieces = [
			..."le la chat l’ami l'ami peut-être été e\u0301te\u0301 Alice".split(
				" ",
			),
			..."« » — … ... . , ! ' \u00A0 \u202F \u00AD \u200B 👩‍🚀 [^1]".split(" "),
			..."*mot* **fort** ***les\u00A0deux*** \\\n".split(" "),
		];
		const paragraph = () =>
			Array.from(
				{ length: 1 + below(12) },
				() => pick(pieces) + pick(["", " ", " ", "  "]),
			).join("");
		const block = () =>
			pick([
				paragraph,
				paragraph,
				paragraph,
				() => "* * *",
				() => `> ${paragraph().replaceAll("\n", "\n> ")}`,
				() => "> Un.\n>\n> > Deux.\n>\n> Trois.",
			])();
		for (let round = 0; round < 400; round++) {
			const before = Array.from({ length: below(8) }, block);
			const after = before.flatMap((text) =>
				pick([
					() => [text],
					() => [text],
					() => [],
					() => [text, block()],
					() => [text.replace(pick(pieces), pick(pieces))],
					() => [block()],
				])(),
			);
			expectComplete(before.join("\n\n"), after.join("\n\n"));
		}
	});
});

describe("grands textes", () => {
	const { below } = createRandom(7);
	const text = (paragraphs: number, words: number, prefix: string) =>
		Array.from({ length: paragraphs }, () =>
			Array.from({ length: words }, () => `${prefix}${below(3000)}`).join(" "),
		);

	// Large : le but est d'écarter un calcul qui croît avec le carré du texte.
	const LIMIT = 5000;

	it(
		"compare 100 000 mots dont chaque paragraphe est retouché",
		() => {
			const before = text(2000, 50, "m");
			const after = before.map((words) => words.replace(/ m\d+ /, " Alice "));
			const rows = compareTexts(before.join("\n\n"), after.join("\n\n"));
			expect(rows.every(({ kind }) => kind === "changed")).toBe(true);
		},
		LIMIT,
	);

	it(
		"compare deux textes de 100 000 mots sans rapport",
		() => {
			const rows = compareTexts(
				text(2000, 50, "a").join("\n\n"),
				text(1500, 70, "b").join("\n\n"),
			);
			expect(rows).toHaveLength(3500);
		},
		LIMIT,
	);

	it(
		"compare un seul paragraphe de 100 000 mots, très retouché",
		() => {
			const [before] = text(1, 100_000, "m");
			const after = before.replace(/m\d*7 /g, "autre ");
			expectComplete(before, after);
		},
		LIMIT,
	);
});

describe("matchSequences", () => {
	it("donne des éléments égaux, dans l'ordre, et le plus possible", () => {
		const { below } = createRandom(3);
		for (let round = 0; round < 500; round++) {
			const random = () => Array.from({ length: below(12) }, () => below(4));
			const a = random();
			const b = random();
			const matches = matchSequences(a, b);
			expect(matches).toHaveLength(longestCommon(a, b));
			expectOrdered(matches);
			for (const [i, j] of matches) expect(a[i]).toBe(b[j]);
		}
	});

	it("s'appuie sur les éléments uniques s'il y a trop de différences", () => {
		const a = Array.from({ length: 6000 }, (_, index) => index);
		const b = a.map((item) => (item % 3 === 0 ? -item - 1 : item));
		const matches = matchSequences(a, b);
		expect(matches).toHaveLength(4000);
		expectOrdered(matches);
	});
});

describe("pairSimilar", () => {
	it("associe dans l'ordre, même en plusieurs tranches", () => {
		const words = (index: number, last: number) =>
			Int32Array.of(index * 3, index * 3 + 1, last);
		const length = 4500;
		const before = Array.from({ length }, (_, i) => words(i, 1_000_000));
		const after = Array.from({ length }, (_, i) => words(i, 2_000_000));
		const pairs = pairSimilar(before, after);
		expect(pairs).toHaveLength(length);
		expect(pairs.every(([a, b]) => a === b)).toBe(true);
	});
});

function expectOrdered(matches: [number, number][]): void {
	for (let index = 1; index < matches.length; index++) {
		expect(matches[index][0]).toBeGreaterThan(matches[index - 1][0]);
		expect(matches[index][1]).toBeGreaterThan(matches[index - 1][1]);
	}
}

function longestCommon(a: number[], b: number[]): number {
	let previous = new Array(b.length + 1).fill(0);
	for (const item of a) {
		const current = [0];
		b.forEach((other, index) => {
			current.push(
				item === other
					? previous[index] + 1
					: Math.max(previous[index + 1], current[index]),
			);
		});
		previous = current;
	}
	return previous[b.length];
}
