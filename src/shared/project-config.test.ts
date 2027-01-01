import { expect, it } from "vitest";

import {
	parseNoteCategoryTitle,
	parseProjectFormat,
	setNoteCategoryTitle,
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
