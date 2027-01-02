import { describe, expect, it } from "vitest";

import {
	addBook,
	type BookFolder,
	type BookTarget,
	listBookFolders,
	moveBook,
	orderBooks,
	removeBook,
} from "./books";
import { parseProjectConfig } from "./project-config";

type Node = Parameters<typeof listBookFolders>[0]["children"][number];

const folders = (...names: string[]): BookFolder[] =>
	names.map((name) => ({ name, hasFiles: true }));

it("ne prend pour tomes que les dossiers visibles de books/", () => {
	const file = (name: string): Node => ({ kind: "file", name });
	const dir = (name: string, ...children: Node[]): Node => ({
		kind: "directory",
		name,
		children,
	});
	const books = dir(
		"books",
		file("a.md"),
		dir(".cache", file("a.md")),
		dir("b1", file("manuscript.yaml")),
		dir("b2", dir("partie", file("a.md"))),
		dir("images", file("a.png")),
		dir("caché", file("._a.md")),
	);
	expect(
		listBookFolders({ children: [dir("notes", file("a.md")), books] }),
	).toEqual([
		{ name: "b1", hasFiles: true },
		{ name: "b2", hasFiles: true },
		{ name: "images", hasFiles: false },
		{ name: "caché", hasFiles: false },
	]);
	expect(listBookFolders({ children: [] })).toEqual([]);
});

describe("ordre affiché", () => {
	const order = (listed: string[], dirs: BookFolder[]) =>
		orderBooks(listed, dirs).map(
			({ name, listed, missing }) =>
				`${name}${listed ? "" : " non listé"}${missing ? " introuvable" : ""}`,
		);

	it.each<[string, string[], BookFolder[], string[]]>([
		["l'ordre de la liste", ["b", "a"], folders("a", "b"), ["b", "a"]],
		[
			"non listés à la fin",
			["b"],
			folders("a", "b", "c"),
			["b", "a non listé", "c non listé"],
		],
		["sans liste", [], folders("a"), ["a non listé"]],
		[
			"introuvable, à sa place",
			["x", "a"],
			folders("a"),
			["x introuvable", "a"],
		],
		[
			"hors de books/",
			["../a", "", "a"],
			folders("a"),
			["../a introuvable", "a"],
		],
		["en double", ["a", "a"], folders("a"), ["a"]],
		["sans tenir compte de la casse", ["Tome1"], folders("tome1"), ["tome1"]],
		[
			"deux dossiers sous Linux",
			["Tome1"],
			folders("tome1", "Tome1"),
			["Tome1", "tome1 non listé"],
		],
		[
			"dossier sans texte, seulement s'il est listé",
			["a"],
			[
				{ name: "a", hasFiles: false },
				{ name: "b", hasFiles: false },
			],
			["a"],
		],
	])("%s", (_, listed, dirs, expected) => {
		expect(order(listed, dirs)).toEqual(expected);
	});
});

const CONFIG = `# Roman
format: 1
books: # dans l'ordre
  - a # Un
  # Le deuxième
  - b
  - c
x:  [1,  2]
`;

describe("déplacer", () => {
	it.each<[string, string, BookTarget, string[]]>([
		["a", "down", { place: "down" }, ["b", "a", "c"]],
		["c", "up", { place: "up" }, ["a", "c", "b"]],
		["c", "before", { place: "before", name: "a" }, ["c", "a", "b"]],
		["a", "after", { place: "after", name: "c" }, ["b", "c", "a"]],
		["a", "up", { place: "up" }, ["a", "b", "c"]],
		["c", "down", { place: "down" }, ["a", "b", "c"]],
		["a", "before b", { place: "before", name: "b" }, ["a", "b", "c"]],
		["a", "after a", { place: "after", name: "a" }, ["a", "b", "c"]],
	])("%s %s", (name, _, target, expected) => {
		const written = moveBook(CONFIG, folders("a", "b", "c"), name, target);
		expect(parseProjectConfig(written ?? "").books).toEqual(expected);
		if (expected.join("") === "abc") expect(written).toBe(CONFIG);
	});

	it("garde le reste du fichier et les commentaires de chaque tome", () => {
		const move = (content: string) =>
			moveBook(content, folders("a", "b", "c"), "c", {
				place: "before",
				name: "a",
			});
		const expected = `# Roman
format: 1
books: # dans l'ordre
  - c
  - a # Un
  # Le deuxième
  - b
x:  [1,  2]
`;
		expect(move(CONFIG)).toBe(expected);
		expect(move(CONFIG.replaceAll("\n", "\r\n"))).toBe(
			expected.replaceAll("\n", "\r\n"),
		);
		expect(move("books: [a, 'b',  c] # x\ny: 1")).toBe(
			"books: [c, a, 'b'] # x\ny: 1",
		);
		expect(move("books:\n- a\n- b\n- c")).toBe("books:\n- c\n- a\n- b");
	});

	it("garde un élément illisible et un tome introuvable", () => {
		const written = moveBook(
			"books:\n  - {k: 1}\n  - perdu\n  - a\n  - b\n",
			folders("a", "b"),
			"b",
			{ place: "up" },
		);
		expect(written).toBe("books:\n  - perdu\n  - b\n  - a\n  - {k: 1}\n");
	});

	it("n'ajoute à la liste que les tomes affichés avant un tome listé", () => {
		const dirs = folders("a", "x", "y", "z");
		const move = (name: string, target: BookTarget) =>
			parseProjectConfig(moveBook("books:\n  - a\n", dirs, name, target) ?? "")
				.books;
		expect(move("a", { place: "down" })).toEqual(["x", "a"]);
		expect(move("y", { place: "before", name: "a" })).toEqual(["y", "a"]);
		expect(move("y", { place: "down" })).toEqual(["a", "x", "z", "y"]);
		expect(
			moveBook("title: T\n", folders("a", "b"), "b", { place: "up" }),
		).toBe("title: T\nbooks:\n  - b\n");
	});

	it("garde le nom listé, même si la casse du dossier diffère", () => {
		expect(
			moveBook("books:\n  - A\n  - b\n", folders("a", "b"), "a", {
				place: "down",
			}),
		).toBe("books:\n  - b\n  - A\n");
	});

	it("renvoie null si un des deux tomes a disparu", () => {
		const target: BookTarget = { place: "before", name: "a" };
		expect(moveBook(CONFIG, [], "x", target)).toBeNull();
		expect(
			moveBook(CONFIG, [], "b", { place: "before", name: "x" }),
		).toBeNull();
	});

	it.each(["books: [", "texte", "- a"])("refuse %j", (content) => {
		expect(() =>
			moveBook(content, folders("a", "b"), "b", { place: "up" }),
		).toThrow();
	});
});

it("retire un tome, sous le nom où il est listé", () => {
	expect(removeBook(CONFIG, folders("a", "b", "c"), "a")).toBe(
		CONFIG.replace("  - a # Un\n", ""),
	);
	expect(removeBook("books:\n  - A\n  - 12\n", folders("a"), "a")).toBe(
		"books:\n  - 12\n",
	);
	expect(removeBook("books:\n  - 12\n  - a\n", [], "12")).toBe(
		"books:\n  - a\n",
	);
	expect(removeBook(CONFIG, folders("x"), "x")).toBe(CONFIG);
	expect(removeBook("title: T\nbooks:\n  - a\n", [], "a")).toBe("title: T\n");
});

describe("dossiers au nom fait de chiffres", () => {
	const dirs = folders("01", "02", "1.10");
	const LIST = "books:\n  - 01 # Un\n  - 02\n  - 1.10\n";

	it("les reconnaît, les déplace et les retire", () => {
		expect(orderBooks(parseProjectConfig(LIST).books, dirs)).toEqual(
			["01", "02", "1.10"].map((name) => ({
				name,
				listed: true,
				missing: false,
			})),
		);
		expect(moveBook(LIST, dirs, "1.10", { place: "up" })).toBe(
			"books:\n  - 01 # Un\n  - 1.10\n  - 02\n",
		);
		expect(moveBook(LIST, dirs, "01", { place: "down" })).toBe(
			"books:\n  - 02\n  - 01 # Un\n  - 1.10\n",
		);
		expect(removeBook(LIST, [], "01")).toBe("books:\n  - 02\n  - 1.10\n");
		expect(removeBook(LIST, dirs, "1.10")).toBe(
			"books:\n  - 01 # Un\n  - 02\n",
		);
	});

	it("garde leur nom quand la liste doit être réécrite", () => {
		const written = moveBook("books: [01,\n  1.10, 02]\n", dirs, "02", {
			place: "before",
			name: "01",
		});
		expect(parseProjectConfig(written ?? "").books).toEqual([
			"02",
			"01",
			"1.10",
		]);
	});
});

it.each(["books: {a: 1}\n", "x: &l [a, b]\nbooks: *l\n"])(
	"refuse de changer %j, qu'on ne saurait pas garder",
	(content) => {
		const dirs = folders("a", "b");
		expect(() => addBook(content, "c")).toThrow();
		expect(() => removeBook(content, dirs, "a")).toThrow();
		expect(() => moveBook(content, dirs, "b", { place: "up" })).toThrow();
	},
);
