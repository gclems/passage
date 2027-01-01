import { parseMarkdown } from "@shared/markdown";
import { describe, expect, it } from "vitest";

import {
	addDocumentLabel,
	cleanSummary,
	noteReference,
	readDocumentFields,
	removeDocumentLabel,
	setDocumentField,
} from "./document-fields";

const BODY = "\n\nUn  texte\n* mal   formé *  \n\n\n";
const file = (header: string) => `---\n${header}\n---\n${BODY}`;
const fields = (content: string) =>
	readDocumentFields(parseMarkdown(content).meta);

describe("lecture", () => {
	it("lit tous les champs, et les absents comme vides", () => {
		expect(
			fields(
				file(
					"type: scene\nstatus: 12\npov: chars.a\nsummary: |\n  Un\n  deux\nlabels: [a, 1, a, null]",
				),
			),
		).toEqual({
			type: "scene",
			status: "12",
			pov: "chars.a",
			summary: "Un\ndeux",
			labels: ["a", "1"],
			unreadable: [],
		});
		expect(fields("Texte.\n")).toMatchObject({ type: "", labels: [] });
		expect(fields(file("labels: seule"))?.labels).toEqual(["seule"]);
	});

	it("signale une forme inattendue et un en-tête invalide", () => {
		expect(
			fields(file("x: &l [a]\nsummary: [a]\nlabels: *l\nstatus: {a: 1}"))
				?.unreadable,
		).toEqual(["status", "summary", "labels"]);
		expect(fields(file("title: ["))).toBeNull();
		expect(fields(file("type: a\ntype: b"))).toBeNull();
		expect(fields(file("Il était une fois"))).toBeNull();
	});
});

describe("champ texte", () => {
	it.each([
		["status: draft  # note\nx:  1", "status: final  # note\nx:  1"],
		["status:\nx: 1", "status: final\nx: 1"],
		// À sa place dans l'ordre des clés.
		[
			"# tête\ntitle:  T # t\nx: [1,  2]\nsummary: S",
			"# tête\ntitle:  T # t\nstatus: final\nx: [1,  2]\nsummary: S",
		],
		["type: scene", "type: scene\nstatus: final"],
		["summary: S", "status: final\nsummary: S"],
		["type: |-\n  a\nx: 1", "type: |-\n  a\nstatus: final\nx: 1"],
		["{type: a, x: 1}", "{ type: a, status: final, x: 1 }"],
		["status: &s draft\nx: 1", "status: &s final\nx: 1"],
		// Une valeur reprise ailleurs n'y change pas.
		[
			"status: &s draft # n\nx: [*s, b]\ny: *s",
			'status: final # n\nx: [&s "draft", b]\ny: *s',
		],
	])("écrit %j", (source, expected) => {
		expect(setDocumentField(file(source), "status", "final")).toBe(
			file(expected),
		);
	});

	it.each([
		["type: a\nstatus: draft\nx:  1", "type: a\nx:  1"],
		["type: a\nstatus: draft", "type: a"],
		["status: |\n  a\n  b\n# fin\nx: 1", "# fin\nx: 1"],
		["status: a\n  b\nx: 1", "x: 1"],
		// Un commentaire de l'auteur n'est jamais perdu.
		["status: draft # à voir\nx: 1", "status: # à voir\nx: 1"],
		["status: | # à voir\n  a\nx: 1", "status: # à voir\nx: 1"],
		["status: # à voir\nx: 1", "status: # à voir\nx: 1"],
		["x:  1", "x:  1"],
	])("vide %j", (source, expected) => {
		expect(setDocumentField(file(source), "status", "")).toBe(file(expected));
	});

	it("retire le dernier champ, et n'ajoute pas d'en-tête pour rien", () => {
		expect(setDocumentField("---\nstatus: a\n---\nT\n", "status", "")).toBe(
			"---\n---\nT\n",
		);
		expect(setDocumentField("T\n", "status", "")).toBe("T\n");
		expect(setDocumentField("T\n", "status", "a")).toBe(
			"---\nstatus: a\n---\n\nT\n",
		);
	});

	it("refuse un en-tête invalide", () => {
		for (const header of ["title: [", "type: a\ntype: b", "du texte"]) {
			const content = file(header);
			expect(() => setDocumentField(content, "status", "a")).toThrow();
			expect(() => addDocumentLabel(content, "a")).toThrow();
		}
	});
});

describe("résumé", () => {
	it.each([
		["type: a\nx: 1", "type: a\nsummary: |-\n  Un : deux\n\n  # trois\nx: 1"],
		[
			"summary: Vieux # note\nx: 1",
			"summary: |- # note\n  Un : deux\n\n  # trois\nx: 1",
		],
		[
			"summary: > # note\n  Vieux\n  texte\n# c\nx: 1",
			"summary: |- # note\n  Un : deux\n\n  # trois\n# c\nx: 1",
		],
		["summary: |\n  Vieux", "summary: |-\n  Un : deux\n\n  # trois"],
	])("écrit plusieurs lignes dans %j", (source, expected) => {
		const text = "Un : deux\n\n# trois";
		const written = setDocumentField(file(source), "summary", text);
		expect(written).toBe(file(expected));
		expect(fields(written)?.summary).toBe(text);
	});

	it("garde les fins de ligne CRLF et le BOM", () => {
		const content = "\uFEFF---\r\ntype: a\r\nx: 1\r\n---\r\n\r\nTexte\r\n";
		const written = setDocumentField(content, "summary", "Un\nDeux");
		expect(written).toBe(
			"\uFEFF---\r\ntype: a\r\nsummary: |-\r\n  Un\r\n  Deux\r\nx: 1\r\n---\r\n\r\nTexte\r\n",
		);
		expect(fields(written)?.summary).toBe("Un\nDeux");
		expect(setDocumentField(written, "summary", "")).toBe(content);
		const labeled = addDocumentLabel(addDocumentLabel(content, "a"), "b");
		expect(labeled).toBe(
			content.replace("x: 1", "labels:\r\n  - a\r\n  - b\r\nx: 1"),
		);
		expect(removeDocumentLabel(removeDocumentLabel(labeled, "a"), "b")).toBe(
			content,
		);
	});

	it.each([
		"12",
		"null",
		"- x",
		"a: b # c",
		"---",
		"Un\n---\nDeux",
		"« L’été »\n\tretrait\n\n\nfin",
		`${"Long ".repeat(60)}fin`,
		'"$&$1\\',
		"| a\n> b",
	])("relit %j, et le garde sur des lignes lisibles", (text) => {
		for (const header of ["", "---\n---\n", file("title: T\nsummary: V # n")]) {
			const written = setDocumentField(`${header}T\n`, "summary", text);
			expect(fields(written)?.summary).toBe(text);
			expect(setDocumentField(written, "summary", text)).toBe(written);
		}
	});

	it("retire ce qui ne peut pas être écrit proprement", () => {
		expect(cleanSummary(" \nA\r\nB\u0000\u0007\n ")).toBe("A\nB");
	});
});

describe("étiquettes", () => {
	it.each([
		["type: a\nx: 1", "type: a\nlabels:\n  - neuve\nx: 1"],
		[
			"labels: # k\n- a # x\n- b\n# fin\nx: 1",
			"labels: # k\n- a # x\n- b\n- neuve\n# fin\nx: 1",
		],
		["labels:\n  -   a", "labels:\n  -   a\n  - neuve"],
		["labels: [a,  b] # c", "labels: [a,  b, neuve] # c"],
		["labels: []\nx: 1", "labels: [neuve]\nx: 1"],
		["labels: a # c\nx: 1", "labels: # c\n  - a\n  - neuve\nx: 1"],
		["labels:\nx: 1", "labels:\n  - neuve\nx: 1"],
		["labels: # k\nx: 1", "labels: # k\n  - neuve\nx: 1"],
		["labels: #k", "labels: #k\n  - neuve"],
		["labels: &l [a]\nx: *l", 'labels: [a, neuve]\nx: &l ["a"]'],
		["labels:\n  - {a: 1}\n  # fin", "labels:\n  - {a: 1}\n  - neuve\n  # fin"],
	])("ajoute à %j", (source, expected) => {
		expect(addDocumentLabel(file(source), "neuve")).toBe(file(expected));
	});

	it("garde le commentaire d'une liste vidée puis remplie", () => {
		const content = file("labels: # mes étiquettes\n  - a\nx: 1");
		const emptied = removeDocumentLabel(content, "a");
		expect(emptied).toBe(file("labels: # mes étiquettes\nx: 1"));
		expect(addDocumentLabel(emptied, "a")).toBe(content);
	});

	it("vide une valeur reprise ailleurs sans la perdre", () => {
		expect(setDocumentField(file("status: &s a\nx: *s"), "status", "")).toBe(
			file('x: &s "a"'),
		);
		const content = file("labels: &l\n  - a\nx: *l");
		expect(removeDocumentLabel(content, "b")).toBe(content);
		expect(removeDocumentLabel(content, "a")).toBe(file('x: &l ["a"]'));
	});

	it("ignore un doublon, à la casse et aux accents près", () => {
		const content = file("labels: [Élève]");
		expect(addDocumentLabel(content, "eleve")).toBe(content);
	});

	it.each([
		[
			"labels:\n  - a # x\n  # milieu\n  - b\nx: 1",
			"labels:\n  # milieu\n  - b\nx: 1",
		],
		["labels:\n  - b\n  - a", "labels:\n  - b"],
		["type: t\nlabels:\n  - a\nx: 1", "type: t\nx: 1"],
		["labels: # k\n  - a\nx: 1", "labels: # k\nx: 1"],
		["labels: [a, 'b',  c] # k", "labels: ['b', c] # k"],
		["labels: a\nx: 1", "x: 1"],
		["labels: [b]", "labels: [b]"],
		["labels:\n  - a\n  - {k: v}", "labels:\n  - {k: v}"],
	])("retire de %j", (source, expected) => {
		expect(removeDocumentLabel(file(source), "a")).toBe(file(expected));
	});

	it.each(["a: b", "a, b", "- x", "12", "[x]", "#a", "'"])(
		"relit l'étiquette %j",
		(label) => {
			for (const header of ["x: 1", "labels: [z]", "labels:\n  - z"]) {
				const written = addDocumentLabel(file(header), label);
				expect(fields(written)?.labels.at(-1)).toBe(label);
				expect(removeDocumentLabel(written, label)).toBe(file(header));
			}
		},
	);
});

it("référence d'une note", () => {
	expect(noteReference("characters", "main-character")).toBe(
		"characters.main-character",
	);
	for (const id of ["", "a b", "a.b", "-a"]) {
		expect(noteReference("characters", id)).toBeNull();
	}
});
