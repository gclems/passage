import {
	documentTitle,
	parseMarkdown,
	setDocumentTitle,
} from "@shared/markdown";
import { describe, expect, it } from "vitest";

const BODY = "\n\nUn  texte\n* mal   formé *  \n\n\n";

describe("changement de titre", () => {
	it.each([
		["title: Ancien # note\ntype: scene", "title: Neuf # note\ntype: scene"],
		[
			"# en-tête\ntags:   [a,  b]\ntitle:   'An: cien'\nx:  1",
			"# en-tête\ntags:   [a,  b]\ntitle:   Neuf\nx:  1",
		],
		["title:\nx: 1", "title: Neuf\nx: 1"],
		["title: # note\nx: 1", "title: Neuf # note\nx: 1"],
		["title: >\n  An\n  cien\nx: 1", "title: Neuf\nx: 1"],
		["title: An\n  cien\nx: 1", "title: Neuf\nx: 1"],
		["type:  scene", "title: Neuf\ntype:  scene"],
		["# seul", "title: Neuf\n# seul"],
		["{title: a, x: 1}", "{title: Neuf, x: 1}"],
	])("%j", (source, expected) => {
		expect(setDocumentTitle(`---\n${source}\n---\n${BODY}`, "Neuf")).toBe(
			`---\n${expected}\n---\n${BODY}`,
		);
	});

	it("garde les fins de ligne CRLF", () => {
		expect(
			setDocumentTitle("---\r\ntype: a\r\n---\r\n\r\nTexte\r\n", "Neuf"),
		).toBe("---\r\ntitle: Neuf\r\ntype: a\r\n---\r\n\r\nTexte\r\n");
	});

	it("ajoute un en-tête s'il n'y en a pas", () => {
		expect(setDocumentTitle("Texte.\n", "Neuf")).toBe(
			"---\ntitle: Neuf\n---\n\nTexte.\n",
		);
		expect(setDocumentTitle("---\n---\nTexte.\n", "Neuf")).toBe(
			"---\ntitle: Neuf\n---\nTexte.\n",
		);
	});

	it.each(["12", "a: b # c", "- x", "« L’été »", '"', "$&$1", "null"])(
		"relit le titre %j",
		(title) => {
			for (const header of ["", "---\n---\n", "---\ntitle: a\nx: 1\n---\n"]) {
				const written = setDocumentTitle(`${header}Texte.\n`, title);
				expect(documentTitle("a.md", parseMarkdown(written).meta)).toBe(title);
			}
		},
	);

	it("ne change pas une valeur qui reprend le titre", () => {
		expect(
			setDocumentTitle("---\ntitle: &a Ancien\ny: *a\n---\n", "Neuf"),
		).toBe('---\ntitle: Neuf\ny: &a "Ancien"\n---\n');
	});

	it("refuse un en-tête invalide", () => {
		expect(() => setDocumentTitle("---\ntitle: [\n---\nT\n", "N")).toThrow();
	});
});
