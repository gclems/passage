import { describe, expect, it } from "vitest";

import {
	createFinder,
	excerptOf,
	foldText,
	type SearchQuery,
} from "./text-search";

const LOOSE = { wholeWord: false, exact: false };

/** Parties du texte trouvées. */
function find(
	text: string,
	query: string,
	options: Partial<SearchQuery> = {},
): string[] {
	const search = { text: query, ...LOOSE, ...options };
	return (
		createFinder(search)?.(foldText(text, { ...search, syntax: true })) ?? []
	).map(({ start, end }) => text.slice(start, end));
}

describe("équivalences", () => {
	it.each([
		["casse et accents", "Élève, ÉLÈVE, eleve", "eleve", 3],
		["accent dans la saisie", "L'eleve", "élève", 1],
		["accents combinants", "E\u0301le\u0300ve", "élève", 1],
		["accents combinants saisis", "Élève", "e\u0301le\u0300ve", 1],
		["œ trouvé par oe", "Un cœur, des ŒUVRES", "oe", 2],
		["oe trouvé par œ", "coeur", "cœur", 1],
		["moitié de œ", "cœur", "co", 0],
		["autre moitié de œ", "cœur", "eur", 0],
		["ß", "Straße", "STRASSE", 1],
		["lettres barrées", "Łódź, Søren", "lodz, soren", 1],
		["apostrophe courbe", "l’été", "l'ete", 1],
		["apostrophe droite", "l'été", "l’été", 1],
		["espace insécable", "Viens\u202F! Dis\u00A0: oui", "viens ! dis : oui", 1],
		["espaces multiples", "un  deux", "un deux", 1],
		["saut de ligne", "un vers\uFFFCun autre", "vers un", 1],
		["saut de ligne entre espaces", "vers \uFFFC un", "vers un", 1],
		["points de suspension", "Et…", "et...", 1],
		["points de suspension saisis", "Et...", "et…", 1],
		["un seul des points", "Et…", ".", 0],
		["trait d'union insécable", "peut\u2011être", "peut-etre", 1],
		["trait d'union conditionnel", "re\u00ADtrou\u00ADver", "retrouver", 1],
		["hors BMP", "𝒜lice 😀 !", "😀 !", 1],
		["deux accents", "Việt", "viet", 1],
		["résultats collés", "aaaa", "aa", 2],
	])("%s", (_, text, query, count) => {
		expect(find(text, query)).toHaveLength(count);
	});

	it.each([
		["« Viens »", '"viens"', "« Viens »"],
		["Il dit «\u00A0Viens\u00A0».", '"Viens"', "«\u00A0Viens\u00A0»"],
		['Il dit "Viens".', "« viens »", '"Viens"'],
		["Il dit “Viens”.", '"viens"', "“Viens”"],
		["Il dit « Viens ».", 'dit "', "dit «"],
		["Il dit « Viens ».", 'viens "', "Viens »"],
		["Il dit « Viens ».", '"', "«"],
		["Il dit « Viens ».", "»", "«"],
	])("guillemets : %s avec %s", (text, query, expected) => {
		expect(find(text, query)[0]).toBe(expected);
	});
});

describe("options", () => {
	it("respecte la casse et les accents", () => {
		const exact = { exact: true };
		const text = "Élève, élève, eleve, E\u0301le\u0300ve, cœur";
		expect(find(text, "Élève", exact)).toEqual(["Élève", "E\u0301le\u0300ve"]);
		expect(find(text, "eleve", exact)).toEqual(["eleve"]);
		expect(find(text, "coeur", exact)).toEqual([]);
		expect(find("l’été\u202F!", "l'été !", exact)).toHaveLength(1);
	});

	it.each([
		["L'ami, l’ami et l'amitié", "ami", 2],
		["peut-être", "être", 1],
		["Éric, générique", "eric", 1],
		["Un mot2, mot", "mot", 1],
		["Hé ! Hé !", "!", 2],
		["Ame\u0301lie", "ame", 0],
		["[Mar]{.smallcaps}ie", "mar", 0],
		["𝒜b b", "b", 1],
	])("mot entier : %s, %s", (text, query, count) => {
		expect(find(text, query, { wholeWord: true })).toHaveLength(count);
	});
});

describe("saisie littérale", () => {
	it.each(["", "  ", "\u00A0", "\u00AD"])("%j ne cherche rien", (text) => {
		expect(createFinder({ text, ...LOOSE })).toBeNull();
	});

	it("n'est jamais une expression régulière", () => {
		const text = "a.b* (c) [d] \\w+ $1 ^|{2}?";
		expect(find(text, text)).toEqual([text]);
		expect(find("abc", "a.c")).toEqual([]);
		expect(find("abc", ".*")).toEqual([]);
		expect(find("aaa", "a+")).toEqual([]);
	});
});

describe("syntaxe cachée", () => {
	it.each([
		["Fin.[^1] Suite.", "fin. suite", ["Fin.[^1] Suite"]],
		["Fin.[^1] Suite.", "1", []],
		["[Alice]{ref=chars.alice} dort", "alice", ["Alice"]],
		[
			"[Alice]{ref=chars.alice} dort",
			"alice dort",
			["Alice]{ref=chars.alice} dort"],
		],
		["[Mar]{.smallcaps}ie", "marie", ["Mar]{.smallcaps}ie"]],
		["[Alice]{ref=chars.alice}", "ref", []],
		["Un [mot] seul", "[mot]", ["[mot]"]],
		["[^1]: Une note 1.", "note 1", ["note 1"]],
		["[^1]: Une note.", "1", []],
		["[^1]: Une note.[^2]", "^", []],
	])("%s, %s", (text, query, expected) => {
		expect(find(text, query)).toEqual(expected);
	});
});

describe("extrait", () => {
	const excerpt = (text: string, part: string) => {
		const start = text.indexOf(part);
		return excerptOf(text, { start, end: start + part.length });
	};

	it("montre le texte visible", () => {
		expect(
			excerpt("[Alice]{ref=chars.alice} dort.[^1]\uFFFCLéo veille.", "dort"),
		).toEqual({ before: "Alice ", match: "dort", after: ". Léo veille." });
		expect(excerpt("[^1]: Une note.", "note")).toEqual({
			before: "Une ",
			match: "note",
			after: ".",
		});
	});

	it("est coupé entre deux mots", () => {
		const { before, after } = excerpt(
			`${"avant ".repeat(20)}ici${" après".repeat(20)}`,
			"ici",
		);
		expect(before).toMatch(/^… (avant )+$/);
		expect(before.length).toBeLessThan(35);
		expect(after).toMatch(/^( après)+ …$/);
		expect(after.length).toBeLessThan(65);
	});
});

describe("textes aléatoires", () => {
	// Générateur à graine : un échec se reproduit.
	let seed = 42;
	const random = (max: number) => {
		seed = (seed * 1103515245 + 12345) % 2147483648;
		return Math.floor((seed / 2147483648) * max);
	};
	const pick = <T>(values: readonly T[]): T => values[random(values.length)];

	// Une lettre de la saisie, et ses écritures possibles dans le texte.
	const VARIANTS: Record<string, string[]> = {
		e: ["e", "E", "é", "É", "e\u0301", "E\u0302\u0323", "ẹ\u0302"],
		a: ["a", "À", "a\u0300"],
		c: ["c", "Ç", "c\u0327"],
		œ: ["œ", "Œ", "oe", "OE", "o\u0308E"],
		"'": ["'", "’", "‘"],
		" ": [" ", "\u00A0", "\u202F", "\uFFFC", " \uFFFC ", "  "],
		"…": ["…", "..."],
		"😀": ["😀"],
		".": ["."],
	};
	const KEYS = Object.keys(VARIANTS);
	// Ne se voit pas dans le texte, même au milieu d'un mot.
	const HIDDEN = ["\u00AD", "\u200B", "[^1]", "[^note-2]"];

	it("trouve chaque écriture, à sa position exacte", () => {
		for (let round = 0; round < 3000; round++) {
			const query = Array.from({ length: 1 + random(6) }, () => pick(KEYS));
			if (query.join("").trim() === "") continue;
			let written = "";
			for (const [index, key] of query.entries()) {
				// Un « … » est le bord de trois points : rien ne s'y glisse.
				if (index > 0 && random(5) === 0) written += pick(HIDDEN);
				written += pick(VARIANTS[key]);
			}
			// Bordures sans rapport avec la saisie.
			const before = pick(["", "Zz", "zé[^1]", "[x]{.smallcaps}z", "ñ𝒜"]);
			const after = pick(["", "z", "[^2]Zz", "\u00ADz", "ñ"]);
			const text = `${before}${written}${after}`;
			const message = JSON.stringify({ text, query: query.join("") });

			expect(find(text, query.join("")), message).toContain(written);
		}
	});

	it("ne trouve rien d'autre que la saisie", () => {
		const fold = (text: string) =>
			foldText(text, { exact: false, syntax: true }).text;
		for (let round = 0; round < 3000; round++) {
			const text = Array.from({ length: 30 }, () =>
				pick([...KEYS.flatMap((key) => VARIANTS[key]), ...HIDDEN]),
			).join("");
			const query = Array.from({ length: 1 + random(2) }, () =>
				pick(KEYS),
			).join("");
			const message = JSON.stringify({ text, query });
			const found = find(text, query);
			for (const part of found) {
				expect(fold(part), message).toBe(fold(query));
			}
			// Aucun oubli : autant que dans le texte plié, hors moitiés de signes.
			if (query.trim() !== "" && !/[.oe]/.test(fold(query))) {
				expect(found.length, message).toBe(
					fold(text).split(fold(query)).length - 1,
				);
			}
		}
	});
});
