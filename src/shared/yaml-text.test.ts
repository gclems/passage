import { describe, expect, it } from "vitest";
import { parse } from "yaml";

import { addBook, moveBook, removeBook } from "./books";
import {
	addDocumentLabel,
	readDocumentFields,
	removeDocumentLabel,
	setDocumentField,
} from "./document-fields";
import { parseMarkdown, setDocumentTitle } from "./markdown/front-matter";
import { parseProjectConfig, parseProjectFormat } from "./project-config";
import { addToYamlList, readYamlList } from "./yaml-text";

const folders = (names: string[]) =>
	names.map((name) => ({ name, hasFiles: true }));

describe("réécriture d'une liste sur plusieurs lignes", () => {
	it.each(["1 # version", "01", "+1", "1e0", "&f 1 # v"])(
		"garde le nombre de « format: %s »",
		(format) => {
			const content = `format: ${format}\ntitle: R\nn: 2 # deux\nbooks: [01, # Un\n 02]\n`;
			expect(parseProjectFormat(content)).toBe(1);
			const dirs = folders(["01", "02"]);
			for (const [written, books] of [
				[moveBook(content, dirs, "02", { place: "up" }), ["02", "01"]],
				[removeBook(content, dirs, "01"), ["02"]],
				[addBook(content, "b"), ["01", "02", "b"]],
			] as const) {
				expect(parseProjectFormat(written ?? "")).toBe(1);
				expect(parse(written ?? "").n).toBe(2);
				expect(parseProjectConfig(written ?? "").books).toEqual(books);
			}
		},
	);

	it("laisse un nombre s'il s'écrit de la même façon", () => {
		expect(
			moveBook(
				"books: [2024, # a\n 1.10]\n",
				folders(["2024", "1.10"]),
				"1.10",
				{
					place: "up",
				},
			),
		).not.toContain('"');
	});

	it("refuse de changer en texte un nombre repris ailleurs", () => {
		const content = "books: [&a 01,\n 02]\nformat: *a\n";
		expect(() =>
			moveBook(content, folders(["01", "02"]), "02", { place: "up" }),
		).toThrow();
	});

	it("garde la forme écrite d'une valeur seule qui devient une liste", () => {
		const written = addToYamlList("books: 01\n", "books", "b");
		expect(readYamlList(written, "books")).toEqual(["01", "b"]);
	});
});

describe("au hasard", () => {
	/** Générateur à graine fixe : un échec se reproduit. */
	function createRandom(seed: number) {
		let state = seed;
		const next = (max: number): number => {
			state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
			return Math.floor((state / 2 ** 32) * max);
		};
		return {
			next,
			pick: <T>(list: readonly T[]): T => list[next(list.length)],
		};
	}
	type Random = ReturnType<typeof createRandom>;

	const VALUES = [
		"1",
		"01",
		"+1",
		"1e0",
		"1.10",
		"0x1F",
		"-0.50",
		".inf",
		"true",
		"~",
		"",
		"'01'",
		'"1"',
		"texte",
		"2027-01-02",
		"[01, 1.0, a]",
		"[01, # x\n  2]",
		"{k: 01, l: [+2]}",
		"|-\n  a\n  01",
		">\n  a\n  b",
		"\n  - 01 # un\n  - 2",
	];
	const ITEMS = ["01", "02", "1.10", "1e3", "+4", "0x1F", "2024", "a", "'03'"];
	const COMMENTS = ["", "", " # note", " # 01"];

	/** Autres clés, dont des nombres commentés ou ancrés, autour d'une liste. */
	function createYaml(random: Random, key: string): string {
		const { next, pick } = random;
		const lines = Array.from({ length: 1 + next(5) }, (_, index) => {
			const value = pick(VALUES);
			const isPlain = !/\n/.test(value);
			const anchor = isPlain && value !== "" && next(5) === 0 ? "&n " : "";
			const line = `k${index}: ${anchor}${value}${isPlain ? pick(COMMENTS) : ""}`;
			return anchor ? `${line}\nr${index}: *n` : line;
		});
		const items = ITEMS.filter(() => next(3) === 0);
		const list = pick([
			() => `[${items.join(", ")}]`,
			() => `[${items.join(", # x\n  ")}]`,
			() => items.map((item) => `\n  - ${item}${pick(COMMENTS)}`).join(""),
			() => `&l [${items.join(",\n  ")}]\ncopie: *l`,
		])();
		lines.splice(next(lines.length + 1), 0, `${key}: ${list}`);
		return `${["format: 1 # version", ...lines].join("\n")}\n`;
	}

	const others = (source: string, key: string) => {
		const { [key]: _, ...rest } = parse(source);
		return rest;
	};
	const sorted = (list: string[]) => [...list].sort();

	it("les tomes gardent leur nom, et le reste sa valeur et son type", () => {
		for (let seed = 1; seed <= 300; seed++) {
			const random = createRandom(seed);
			const content = createYaml(random, "books");
			const { books } = parseProjectConfig(content);
			const dirs = folders(books);
			const check = (written: string, expected: string[]) => {
				const label = `graine ${seed} :\n${content}\n=>\n${written}`;
				expect(others(written, "books"), label).toStrictEqual(
					others(content, "books"),
				);
				expect(sorted(parseProjectConfig(written).books), label).toEqual(
					sorted(expected),
				);
			};
			check(addBook(content, "neuf"), [...books, "neuf"]);
			if (books.length === 0) continue;
			const name = random.pick(books);
			check(
				removeBook(content, dirs, name),
				books.filter((book) => book !== name),
			);
			const written = moveBook(content, dirs, name, {
				place: random.pick(["before", "after"]),
				name: random.pick(books),
			});
			check(written ?? "", books);
		}
	});

	it("de même pour l'en-tête d'un document", () => {
		for (let seed = 1; seed <= 300; seed++) {
			const random = createRandom(seed);
			const header = createYaml(random, "labels");
			const content = `---\n${header}---\n\nTexte.\n`;
			const labels = readDocumentFields(parseMarkdown(content).meta)?.labels;
			if (!labels) throw new Error(header);
			const check = (written: string, key: string, expected = labels) => {
				const label = `graine ${seed} :\n${content}\n=>\n${written}`;
				const { meta, body } = parseMarkdown(written);
				expect(body).toBe("\nTexte.\n");
				expect(others(String(meta), key), label).toStrictEqual(
					others(header, key),
				);
				if (key === "labels") {
					expect(readDocumentFields(meta)?.labels, label).toEqual(expected);
				}
			};
			check(addDocumentLabel(content, "neuf"), "labels", [...labels, "neuf"]);
			check(setDocumentField(content, "status", "01"), "status");
			check(setDocumentTitle(content, "Neuf"), "title");
			if (labels.length === 0) continue;
			const label = random.pick(labels);
			check(
				removeDocumentLabel(content, label),
				"labels",
				labels.filter((other) => other !== label),
			);
		}
	});
});
