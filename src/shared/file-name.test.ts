import { expect, it } from "vitest";

import { toFileName, toReadableFileName } from "./file-name";

it.each([
	["Alice Dupont", "alice-dupont"],
	["L’Épée d'Œdipe — n° 2 !", "l-epee-d-oedipe-n-2"],
	["Straße Łódź İstanbul", "strasse-lodz-istanbul"],
	["../..\\etc", "etc"],
	["--a--", "a"],
	["東京", "note"],
	["???", "note"],
	["", "note"],
	["CON", "con-2"],
	["aux.", "aux-2"],
	["LPT1", "lpt1-2"],
	["console", "console"],
])("%j : %s", (title, expected) => {
	expect(toFileName(title, [], "note")).toBe(expected);
});

it("évite les noms pris, sans tenir compte de la casse", () => {
	expect(toFileName("Alice", ["ALICE", "alice-2"], "note")).toBe("alice-3");
	expect(toFileName("?", ["Note"], "note")).toBe("note-2");
});

it("borne la longueur sans tiret final", () => {
	const name = toFileName(`${"a".repeat(59)} b`, [], "note");
	expect(name).toBe("a".repeat(59));
});

it.each([
	["L'été : suite ?", "L'été suite"],
	["../..\\a/b", "....ab"],
	["  Le  Chêne... ", "Le Chêne"],
	["CON", "CON_"],
	["aux.docx", "aux.docx_"],
	["???", ""],
])("nom lisible de %j : %j", (title, expected) => {
	expect(toReadableFileName(title)).toBe(expected);
});
