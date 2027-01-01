import { expect, it } from "vitest";

import {
	findSpellCheckerLanguage,
	isFrench,
	languageName,
	normalizeLanguage,
} from "./language";

it.each([
	["fr", "fr"],
	["fr-CA", "fr"],
	["en-GB", "en-GB"],
	["en", "en-US"],
	["en-IE", "en-US"],
	["pt-PT", "pt-PT"],
	["de-CH", "de"],
	["ja", null],
])("dictionnaire de %s", (language, expected) => {
	const available = ["de", "en-US", "en-GB", "fr", "pt-BR", "pt-PT"];
	expect(findSpellCheckerLanguage(language, available)).toBe(expected);
});

it("reconnaît le français, sans confondre le frison", () => {
	expect(["fr", "fr-CA", "fy", "fro", "en"].filter(isFrench)).toEqual([
		"fr",
		"fr-CA",
	]);
});

it("nomme une langue dans celle de l'interface", () => {
	expect(languageName("en-GB", "fr")).toBe("Anglais britannique");
	expect(languageName("fr", "en")).toBe("French");
});

it.each(["fr-x-perso", "fr-u-co-phonebk", "fr-t-en"])(
	"garde le tag à extension %s, sans nom connu",
	(language) => {
		expect(normalizeLanguage(language)).toBe(language);
		expect(languageName(language, "fr")).toBe(language);
	},
);

it("garde un tag sans nom", () => {
	expect(languageName("qxz", "fr")).toMatch(/^qxz$/i);
});
