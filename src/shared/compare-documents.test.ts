import { describe, expect, it } from "vitest";

import { compareDocuments } from "./compare-documents";

const PATH = "books/b1/scene1.md";
const compare = (before: string, after: string) =>
	compareDocuments(PATH, before, after);
const file = (header: string, body = "Texte.\n") =>
	`---\n${header}\n---\n\n${body}`;

describe("compareDocuments", () => {
	it("ne trouve rien entre deux contenus identiques", () => {
		const content = file("title: Un");
		expect(compare(content, content)).toMatchObject({
			rows: [{ kind: "same" }],
			fields: [],
			hasOtherFields: false,
			isOnlyWrittenDifferently: false,
		});
	});

	it("donne les champs changés, ajoutés et retirés", () => {
		const { fields, hasOtherFields } = compare(
			file("title: Un\nstatus: draft\nlabels: [a, b]\nid: x"),
			file("title: Deux\npov: characters.alice\nlabels: [b]\nid: x"),
		);
		expect(fields).toEqual([
			{ field: "title", before: "Un", after: "Deux" },
			{ field: "status", before: "draft", after: "" },
			{ field: "pov", before: "", after: "characters.alice" },
			{ field: "labels", before: "a, b", after: "b" },
		]);
		expect(hasOtherFields).toBe(false);
	});

	it("ne tient pas compte des fins de ligne de l'en-tête", () => {
		const before = file("title: Un\nsummary: |-\n  a\n  b # c").replaceAll(
			"\n",
			"\r\n",
		);
		const after = before
			.replaceAll("\r\n", "\n")
			.replace("Texte.", "Texte. Plus.");
		expect(compare(before, after)).toMatchObject({
			fields: [],
			hasOtherFields: false,
		});
		expect(
			compare(before, after.replace("title: Un", "title: Deux")),
		).toMatchObject({
			fields: [{ field: "title", before: "Un", after: "Deux" }],
			hasOtherFields: false,
		});
	});

	it("garde un commentaire pour inchangé si seul un champ a changé", () => {
		const { hasOtherFields } = compare(
			file("# début\ntitle: Un # note\nstatus: draft"),
			file("# début\ntitle: Deux # note\nstatus: draft\npov: a.b"),
		);
		expect(hasOtherFields).toBe(false);
	});

	it.each([
		["commentaire et titre", "title: Un # note", "title: Deux"],
		["clé inconnue", "title: Un\nid: x", "title: Un\nid: y"],
		["clé inconnue et titre", "title: Un\nid: x", "title: Deux\nid: y"],
		["commentaire", "title: Un", "title: Un # note"],
		["en-tête invalide", "title: Un", "title: [Un"],
		["champ illisible", "status: {a: 1}", "status: {a: 2}"],
	])("signale un autre changement d'en-tête : %s", (_, before, after) => {
		expect(compare(file(before), file(after)).hasOtherFields).toBe(true);
	});

	it("distingue un fichier écrit autrement d'un fichier identique", () => {
		const written = (body: string) =>
			compare(file("title: Un", "Un. Deux.\n"), file("title: Un", body))
				.isOnlyWrittenDifferently;
		expect(written("Un.\nDeux.\n")).toBe(true);
		expect(written("\nUn. Deux.\n")).toBe(false);
		expect(written("Un. Trois.\n")).toBe(false);
	});
});
