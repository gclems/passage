import { compareTexts } from "@shared/text-diff";
import { describe, expect, it } from "vitest";

import { foldRows } from "@/routes/project/-components/compare/fold-rows";

const fold = (before: string[], after: string[]) =>
	foldRows(compareTexts(before.join("\n\n"), after.join("\n\n"))).map((part) =>
		part.kind === "fold"
			? part.rows.length
			: `${part.change ?? ""}${(part.row.after ?? part.row.before)?.text}`,
	);

describe("foldRows", () => {
	it("garde un paragraphe de chaque côté des changements", () => {
		const before = ["a", "b", "c", "d", "e", "f", "g", "h"];
		const after = ["a", "b", "c", "X", "d", "e", "f", "g", "h", "Y"];
		expect(fold(before, after)).toEqual([2, "c", "0X", "d", 3, "h", "1Y"]);
	});

	it("ne replie pas un paragraphe seul", () => {
		expect(fold(["a", "b", "c", "d"], ["a", "b", "X", "c", "d"])).toEqual([
			"a",
			"b",
			"0X",
			"c",
			"d",
		]);
	});

	it("replie tout un texte inchangé", () => {
		expect(fold(["a", "b", "c"], ["a", "b", "c"])).toEqual([3]);
		expect(fold([], [])).toEqual([]);
	});
});
