import { expect, it } from "vitest";

import {
	parseNoteCategoryTitle,
	parseProjectConfig,
	parseProjectFormat,
	setNoteCategoryTitle,
	setProjectLanguage,
} from "./project-config";

it.each([
	["format: 2\n", 2],
	["format: 1.5\n", 1.5],
	["title: [\nformat: 2\n", 2],
	["format: 2\ntitle: a: b\n", 2],
	["title: A\n", null],
	["format: deux\n", null],
	["format:\n", null],
	["", null],
	["texte", null],
])("format de %j", (content, expected) => {
	expect(parseProjectFormat(content)).toBe(expected);
});

it.each([
	["title: Lieux\n", "Lieux"],
	["name: Lieux\n", "Lieux"],
	["title: Lieux\nname: Ancien\n", "Lieux"],
	["{}", ""],
])("titre de catégorie de %j", (content, expected) => {
	expect(parseNoteCategoryTitle(content)).toBe(expected);
});

it.each([
	["", "title: Neuf\n"],
	["title: Lieux # a\nx:  [1,  2] # b\n", "title: Neuf # a\nx:  [1,  2] # b\n"],
	["# a\nname:  Lieux # b\nx: 1\n", "# a\ntitle:  Neuf # b\nx: 1\n"],
	["name: Ancien\ntitle: Lieux\n", "name: Neuf\ntitle: Neuf\n"],
	["title:\nname: Ancien\n", "title: Neuf\nname: Neuf\n"],
	["name:\n  fr: Lieux\n", "title: Neuf\nname:\n  fr: Lieux\n"],
	["x: 1", "title: Neuf\nx: 1"],
])("nouveau titre de catégorie dans %j", (content, expected) => {
	const written = setNoteCategoryTitle(content, "Neuf");
	expect(written).toBe(expected);
	expect(parseNoteCategoryTitle(written)).toBe("Neuf");
});

it.each(["title: [", "texte", "- a"])(
	"refuse de changer le titre dans %j",
	(content) => {
		expect(() => setNoteCategoryTitle(content, "Neuf")).toThrow();
	},
);

it.each([
	["language: fr\n", "fr"],
	["language: EN-gb # a\n", "en-GB"],
	["language: no\n", "no"],
	["language: oc\n", "oc"],
	["title: A\n", null],
	["language:\n", null],
	["language: fr_FR\n", null],
	["language: en français\n", null],
	["language: [fr]\n", null],
	["language: 12\n", null],
])("langue de %j", (content, expected) => {
	expect(parseProjectConfig(content).language).toBe(expected);
});

it.each([
	["# a\nlanguage: fr # b\nx: 1\n", "# a\nlanguage: no # b\nx: 1\n"],
	["title: A\nlanguage:\n  - fr\n", "title: A\nlanguage:\n  no\n"],
	["title: A # b\n", "language: no\ntitle: A # b\n"],
])("nouvelle langue dans %j", (content, expected) => {
	const written = setProjectLanguage(content, "no");
	expect(written).toBe(expected);
	expect(parseProjectConfig(written).language).toBe("no");
});

it.each([
	[
		"books:\n  - 01\n  - 1.10\n  - 1e3\n  - 2024\n",
		["01", "1.10", "1e3", "2024"],
	],
	["books: ['01', a, [], null, {k: 1}]", ["01", "a"]],
	["x: &l [01]\nbooks: *l\n", ["01"]],
	["books: {a: 1}", []],
	["books: a", []],
	["title: A", []],
	["- a", []],
	["", []],
])("tomes de %j", (content, expected) => {
	expect(parseProjectConfig(content).books).toEqual(expected);
});

it.each([
	["statuses:\n  - idée\n  - ' écrit '\n  - idée\n  - 1", ["idée", "écrit"]],
	["title: A", ["draft", "revised", "final"]],
	["statuses: []", ["draft", "revised", "final"]],
	["statuses: null", ["draft", "revised", "final"]],
])("statuts de %j", (content, expected) => {
	expect(parseProjectConfig(content).statuses).toEqual(expected);
});
