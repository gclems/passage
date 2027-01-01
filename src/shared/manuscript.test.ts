import { describe, expect, it } from "vitest";

import {
	createDocumentId,
	isDocumentId,
	type ManuscriptEntry,
	parseManuscript,
	readTitleComments,
	stringifyManuscript,
} from "./manuscript";

const entry = (id: string, ...children: ManuscriptEntry[]) => ({
	id,
	children,
});

const CANONICAL = `title: Tome 1
story:
  - id: a1b2c3d4 # Intro
  - id: k3f9a2c1 # Partie 1
    children:
      - id: p8d1c4e7 # Chapitre 1 : l'arrivée # 2
        children:
          - id: s7b2e1f0
          - id: "12345678" # Le dîner
trash:
  - id: s0c4d8a5 # Ancienne ouverture
`;
const TITLES = new Map([
	["a1b2c3d4", "Intro"],
	["k3f9a2c1", "Partie 1"],
	["p8d1c4e7", "Chapitre 1 :\n l'arrivée # 2 "],
	["12345678", "Le dîner"],
	["s0c4d8a5", "Ancienne ouverture"],
]);

describe("identifiants", () => {
	it("crée des identifiants neutres qui ne sont pas des nombres", () => {
		for (let i = 0; i < 2000; i++) {
			const id = createDocumentId();
			expect(id).toMatch(/^[a-z0-9]{8}$/);
			expect(parseManuscript(`story:\n  - id: ${id}\n`).story).toEqual([
				entry(id),
			]);
			expect(id).not.toMatch(/^\d+(e\d+)?$/);
		}
	});

	it.each([
		["k3f9a2c1", true],
		["chapter1", true],
		["Été à la mer", true],
		["", false],
		[".", false],
		["..", false],
		["../autre", false],
		["partie/ch", true],
		["a/../b", false],
		["a/./b", false],
		["/a", false],
		["a/", false],
		["a//b", false],
		["a/.git/b", false],
		["a/ b", false],
		["a\\b", false],
		["a\0b", false],
		[".git", false],
		[" a", false],
	])("%j : %s", (id, expected) => {
		expect(isDocumentId(id)).toBe(expected);
	});
});

describe("lecture de manuscript.yaml", () => {
	it("lit la structure et la corbeille", () => {
		expect(parseManuscript(CANONICAL)).toEqual({
			title: "Tome 1",
			story: [
				entry("a1b2c3d4"),
				entry(
					"k3f9a2c1",
					entry("p8d1c4e7", entry("s7b2e1f0"), entry("12345678")),
				),
			],
			trash: [entry("s0c4d8a5")],
		});
	});

	it("lit l'ancienne clé structuration", () => {
		expect(
			parseManuscript(
				"title: T\nstructuration:\n  - chapter1.md:\n      - scene1.md\n  - chapter2.md\n",
			),
		).toEqual({
			title: "T",
			story: [entry("chapter1", entry("scene1")), entry("chapter2")],
			trash: [],
		});
	});

	it("lit un ancien document rangé dans un sous-dossier", () => {
		expect(
			parseManuscript(
				"structuration:\n  - partie/ch.md:\n      - s.md\n  - z.md\n",
			).story,
		).toEqual([entry("partie/ch", entry("s")), entry("z")]);
	});

	it("ne retire .md que dans l'ancienne forme", () => {
		const previous = "story:\n  - f.md.md\n  - g.md:\n  - id: h.md\n";
		const manuscript = parseManuscript(previous);
		expect(manuscript.story).toEqual([
			entry("f.md"),
			entry("g"),
			entry("h.md"),
		]);
		const written = stringifyManuscript(manuscript, new Map(), previous);
		expect(parseManuscript(written)).toEqual(manuscript);
	});

	it("lit les titres en commentaire", () => {
		expect(readTitleComments(CANONICAL)).toEqual(
			new Map([...TITLES, ["p8d1c4e7", "Chapitre 1 : l'arrivée # 2"]]),
		);
	});

	it("lit plusieurs documents sous le même tiret", () => {
		expect(
			parseManuscript(
				"structuration:\n  - a.md:\n      - b.md\n    c.md:\n      - d.md\n    k: 1\n",
			).story,
		).toEqual([entry("a", entry("b")), entry("c", entry("d"))]);
	});

	it("suit les références YAML, sans boucler", () => {
		expect(
			parseManuscript(
				"liste: &l\n  - id: b\nstory:\n  - id: a\n    children: *l\n",
			).story,
		).toEqual([entry("a", entry("b"))]);
		expect(() =>
			parseManuscript("story: &l\n  - id: a\n    children: *l\n"),
		).toThrow();
	});

	it("garde la forme écrite d'un identifiant numérique", () => {
		expect(
			parseManuscript("story:\n  - id: 00012345\n  - id: 1234e567\n").story,
		).toEqual([entry("00012345"), entry("1234e567")]);
	});

	it("ignore les identifiants invalides ou en double, pas leurs enfants", () => {
		expect(
			parseManuscript(`story:
  - id: ../a
    children:
      - id: b
  - id: c
  - id: c
    children:
      - id: d
  -
  - [e]
trash:
  - id: b
`),
		).toEqual({
			title: "",
			story: [entry("b"), entry("c"), entry("d")],
			trash: [],
		});
	});

	it.each(["", "texte", "- a", "story: null", "story:\n"])(
		"%j : vide",
		(content) => {
			expect(parseManuscript(content)).toEqual({
				title: "",
				story: [],
				trash: [],
			});
		},
	);

	it("refuse un YAML invalide", () => {
		expect(() => parseManuscript("story: [")).toThrow();
	});
});

describe("écriture de manuscript.yaml", () => {
	it("aller-retour stable de la forme canonique", () => {
		const manuscript = parseManuscript(CANONICAL);
		expect(stringifyManuscript(manuscript, TITLES, CANONICAL)).toBe(CANONICAL);
		expect(stringifyManuscript(manuscript, TITLES)).toBe(CANONICAL);
	});

	it("convertit l'ancienne forme sans perdre d'identifiant", () => {
		const previous =
			"structuration:\n  - chapter1.md:\n      - scene1.md\ntitle: T\n";
		expect(
			stringifyManuscript(parseManuscript(previous), new Map(), previous),
		).toBe(
			"title: T\nstory:\n  - id: chapter1\n    children:\n      - id: scene1\ntrash: []\n",
		);
	});

	it("garde les clés inconnues, même après un déplacement", () => {
		const long = "mot ".repeat(40).trim();
		const previous = `# En-tête
title: T
note: ${long}
story:
  - id: a # Ancien titre
    color: red
    children:
      - id: b
        tags:
          - x
`;
		const written = stringifyManuscript(
			{ title: "U", story: [entry("b", entry("a"))], trash: [] },
			new Map([["a", "Nouveau titre"]]),
			previous,
		);
		expect(written).toBe(`# En-tête
title: U
story:
  - id: b
    tags:
      - x
    children:
      - id: a # Nouveau titre
        color: red
trash: []
note: ${long}
`);
	});

	it("garde les éléments illisibles", () => {
		const previous = `title: 1984
story:
  - id: ../a
    children:
      - id: b
  - ../c.md:
      - d.md
  - ../e.md
  - ../f.md:
      - g.md
    k: 1
    h.md:
`;
		const written = stringifyManuscript(
			parseManuscript(previous),
			new Map(),
			previous,
		);
		expect(written).toBe(`title: 1984
story:
  - id: b
  - id: d
  - id: g
  - id: h
  - id: ../a
  - ../c.md
  - ../e.md
  - ../f.md: null
    k: 1
trash: []
`);
		expect(
			stringifyManuscript(parseManuscript(written), new Map(), written),
		).toBe(written);
	});

	it("réécrit sans perte un ancien sous-dossier et plusieurs clés", () => {
		const previous =
			"structuration:\n  - partie/ch.md:\n      - s.md\n    k: 1\n    c.md:\n      - d.md\n";
		const written = stringifyManuscript(
			parseManuscript(previous),
			new Map(),
			previous,
		);
		expect(written).toBe(`story:
  - id: partie/ch
    k: 1
    children:
      - id: s
  - id: c
    children:
      - id: d
trash: []
`);
		expect(
			stringifyManuscript(parseManuscript(written), new Map(), written),
		).toBe(written);
	});

	it("réunit les clés inconnues d'un document en double", () => {
		const previous =
			"story:\n  - id: a\n    k: 1\n    l: [x]\n  - id: a\n    z: 2\n    l: [x]\n";
		expect(
			stringifyManuscript(parseManuscript(previous), new Map(), previous),
		).toBe("story:\n  - id: a\n    k: 1\n    l: [ x ]\n    z: 2\ntrash: []\n");
	});

	it.each([
		[
			"référence YAML",
			[entry("a")],
			"liste: &l\n  - id: b\nstory:\n  - id: a\n    children: *l\n",
		],
		[
			"document en double aux clés contradictoires",
			[entry("a")],
			"story:\n  - id: a\n    k: 1\n  - id: a\n    k: 2\n",
		],
		["identifiant invalide", [entry("../a")], ""],
		["identifiant en double", [entry("a", entry("a"))], ""],
		["fichier invalide", [], "story: ["],
		["fichier d'une autre forme", [], "texte"],
	])("refuse : %s", (_name, story, previous) => {
		expect(() =>
			stringifyManuscript({ title: "", story, trash: [] }, new Map(), previous),
		).toThrow();
	});
});
