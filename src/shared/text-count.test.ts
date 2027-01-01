import { describe, expect, it } from "vitest";

import { markdownToDoc } from "./markdown";
import { countDoc, countText } from "./text-count";

const words = (text: string) => countText(text).words;
const countMarkdown = (markdown: string) => {
	const count = countDoc(markdownToDoc(markdown));
	return [count.words, count.characters, count.charactersWithoutSpaces];
};

describe("mots", () => {
	it.each([
		["", 0],
		["   ", 0],
		["l'ami", 1],
		["l’ami", 1],
		["aujourd'hui", 1],
		["aujourd’hui", 1],
		["peut-être", 1],
		["A-t-il dit 3,50 ?", 3],
		["«\u00A0Viens\u202F!\u00A0»", 1],
		["« Viens ! » dit-il.", 2],
		["— Viens, dit-elle.", 2],
		["Lui—même", 2],
		["Et… rien ?", 2],
		["Il a 10\u202F000 francs", 4],
		["En 1914\u00A01918", 3],
		["Un vers\uFFFCun autre", 4],
		["E\u0301lodie dort", 2],
		["東京 Москва", 2],
	])("%j : %i", (text, expected) => {
		expect(words(text)).toBe(expected);
	});
});

describe("signes", () => {
	it.each([
		["l'ami", 5, 5],
		["Il pleut.", 9, 8],
		["«\u00A0Viens\u202F!\u00A0»", 11, 8],
		["Un vers\uFFFCun autre", 15, 13],
		// Espaces de bordure, absentes du fichier.
		[" Il pleut. ", 9, 8],
		// Accent combinant, trait d'union conditionnel, caractère hors BMP.
		["E\u0301t\u00ADé", 3, 3],
		["𝒜", 1, 1],
	])("%j : %i, %i hors espaces", (text, characters, withoutSpaces) => {
		expect(countText(text)).toMatchObject({
			characters,
			charactersWithoutSpaces: withoutSpaces,
		});
	});
});

describe("Markdown", () => {
	it.each([
		["mise en forme", "Du **gras** et *ita*lique.\n", [4, 20, 17]],
		["une phrase par ligne", "Il pleut.\nElle sort.\n", [4, 20, 17]],
		["paragraphes", "Un.\n\nDeux.\n", [2, 8, 8]],
		["saut de ligne", "Un\\\ndeux\n", [2, 6, 6]],
		["séparateur de scène", "Un.\n\n* * *\n\nDeux.\n", [2, 8, 8]],
		["citation", "> Un.\n>\n> Deux.\n", [2, 8, 8]],
		["échappement", "Un \\* seul\n", [2, 9, 7]],
		["référence", "[Alice]{ref=chars.alice alias=x} dort.\n", [2, 11, 10]],
		["petites capitales", "[Mar]{.smallcaps}ie\n", [1, 5, 5]],
		["crochets dans un span", "[un [b] c]{.smallcaps}\n", [3, 8, 6]],
		["crochets ordinaires", "Un \\[mot\\]\n", [2, 8, 7]],
		["note", "Fin.[^1]\n\n[^1]: Une longue note.\n", [1, 4, 4]],
		["document vide", "", [0, 0, 0]],
	])("%s", (_, markdown, expected) => {
		expect(countMarkdown(markdown)).toEqual(expected);
	});
});

describe("partie d'un paragraphe", () => {
	const text = "Voici [Alice]{ref=chars.alice}. Fin.[^1]";

	it.each([
		["Voici", 1, 5],
		[" ", 0, 1],
		["[Ali", 1, 3],
		["e]{ref=ch", 1, 1],
		["ref=chars", 0, 0],
		["Fin.[^", 1, 4],
	])("%j", (part, words, characters) => {
		const from = text.indexOf(part);
		expect(countText(text, from, from + part.length)).toMatchObject({
			words,
			characters,
		});
	});
});
