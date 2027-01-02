import type { DocumentType } from "@shared/document-fields";
import { describe, expect, it } from "vitest";

import {
	availableView,
	filterTitles,
	findPlace,
	focusAfterDeletion,
} from "@/routes/project/-hooks/panel-view";
import {
	type Book,
	countChapters,
	type ManuscriptNode,
} from "@/routes/project/-hooks/use-books";
import type { NoteCategory } from "@/routes/project/-hooks/use-notes";

const node = (
	id: string,
	title: string,
	type: DocumentType = "chapter",
	children: ManuscriptNode[] = [],
): ManuscriptNode => ({
	id,
	filePath: id,
	title,
	type,
	labels: [],
	missing: false,
	body: "",
	children,
});

const book = (name: string, changes: Partial<Book> = {}): Book => ({
	name,
	title: name,
	nodes: [],
	trash: [],
	unclassified: [],
	listed: true,
	missing: false,
	invalid: false,
	...changes,
});

const nodes = [
	node("p1", "Première partie", "part", [
		node("c1", "L'été à Kerloc", "chapter", [
			node("s1", "Le cœur du phare", "scene"),
		]),
		node("c2", "Élise"),
	]),
	node("c3", "Épilogue"),
];
const b1 = book("b1", { nodes });
const b2 = book("b2", {
	trash: [node("t1", "Jeté", "chapter", [node("t2", "Scène jetée", "scene")])],
	unclassified: [
		{ id: "u1", filePath: "u1", title: "Idée", labels: [], body: "" },
	],
});
const categories: NoteCategory[] = [
	{
		name: "characters",
		title: "Personnages",
		notes: [
			{
				filePath: "notes/characters/a.md",
				title: "Alice",
				id: "a",
				body: "",
			},
		],
	},
];

describe("nombre de chapitres", () => {
	it("compte les chapitres à toute profondeur, et eux seuls", () => {
		expect(countChapters(nodes)).toBe(3);
		expect(countChapters([])).toBe(0);
	});
});

describe("filtre des titres", () => {
	const paths = (text: string) => {
		const found = filterTitles(nodes, text);
		return found && [...found].sort();
	};

	it("montre tout sans saisie", () => {
		expect(paths("")).toBeNull();
		expect(paths("  ")).toBeNull();
	});

	it("ignore la casse et les accents", () => {
		expect(paths("ELISE")).toEqual(["c2", "p1"]);
		expect(paths(" épi ")).toEqual(["c3"]);
		expect(paths("coeur")).toEqual(["c1", "p1", "s1"]);
	});

	it("garde les ancêtres d'un titre trouvé, pas ses enfants", () => {
		expect(paths("kerloc")).toEqual(["c1", "p1"]);
		expect(paths("partie")).toEqual(["p1"]);
	});

	it("ne trouve rien", () => {
		expect(paths("zzz")).toEqual([]);
	});
});

describe("liste où est un document", () => {
	const place = (path: string) => findPlace(path, [b1, b2], categories);

	it("donne sa liste, son tome et les lignes à déplier", () => {
		expect(place("s1")).toEqual({
			view: "manuscript",
			book: "b1",
			ancestors: ["p1", "c1"],
		});
		expect(place("u1")).toMatchObject({ view: "unclassified", book: "b2" });
		expect(place("t2")).toMatchObject({ view: "trash", book: "b2" });
		expect(place("notes/characters/a.md")).toEqual({
			view: "notes",
			book: null,
			ancestors: ["notes/characters"],
		});
	});

	it("ne trouve pas un document qui n'est pas encore lu", () => {
		expect(place("nouveau")).toBeNull();
	});
});

describe("liste montrée", () => {
	it("revient au manuscrit quand la liste est vide", () => {
		expect(availableView("trash", b2)).toBe("trash");
		expect(availableView("unclassified", b2)).toBe("unclassified");
		expect(availableView("trash", b1)).toBe("manuscript");
		expect(availableView("unclassified", b1)).toBe("manuscript");
		expect(availableView("trash", null)).toBe("manuscript");
		expect(availableView("notes", null)).toBe("notes");
	});
});

describe("focus après une suppression", () => {
	const note = (name: string, title: string) => ({
		filePath: `notes/${name}.md`,
		title,
		id: "",
		body: "",
	});
	const list: NoteCategory[] = [
		{
			name: "people",
			title: "Personnages",
			notes: [
				note("people/alice", "Alice Le Goff"),
				note("people/jeanne", "Jeanne Le Goff"),
				note("people/yann", "Yann Morvan"),
			],
		},
		{ name: "places", title: "Lieux", notes: [note("places/a", "Alizé")] },
	];
	const focused = (path: string, filter = "") =>
		focusAfterDeletion(`notes/${path}`, list, filter);

	it("passe à la ligne suivante, sinon à la précédente ou à la catégorie", () => {
		expect(focused("people/alice.md")).toBe("notes/people/jeanne.md");
		expect(focused("people/yann.md")).toBe("notes/people/jeanne.md");
		expect(focused("places/a.md")).toBe("notes/places");
		expect(focused("people")).toBe("notes/places");
		expect(focused("places")).toBe("notes/people");
	});

	it("ne choisit jamais une ligne que le filtre masque", () => {
		expect(focused("people/alice.md", "alice")).toBeNull();
		expect(focused("people/alice.md", "an")).toBe("notes/people/jeanne.md");
		expect(focused("people/alice.md", "morvan")).toBe("notes/people/yann.md");
		expect(focused("people/alice.md", "ali")).toBe("notes/places");
		expect(focused("places/a.md", "lieux")).toBe("notes/places");
		expect(focused("people", "goff")).toBeNull();
	});
});
