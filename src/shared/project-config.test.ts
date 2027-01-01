import { expect, it } from "vitest";

import { parseNoteCategoryTitle, parseProjectFormat } from "./project-config";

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
