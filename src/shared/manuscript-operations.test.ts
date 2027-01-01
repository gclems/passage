import { describe, expect, it } from "vitest";

import type { Manuscript, ManuscriptEntry } from "./manuscript";
import {
	type Direction,
	entryIds,
	insertEntry,
	MissingEntryError,
	moveEntry,
	type Position,
	removeEntries,
	restoreEntry,
	shiftEntry,
	trashEntry,
} from "./manuscript-operations";

const entry = (id: string, ...children: ManuscriptEntry[]) => ({
	id,
	children,
});

/** a, b(c(d), e), f ; corbeille : t(u) */
const MANUSCRIPT: Manuscript = {
	title: "T",
	story: [
		entry("a"),
		entry("b", entry("c", entry("d")), entry("e")),
		entry("f"),
	],
	trash: [entry("t", entry("u"))],
};

/** « a b(c(d) e) f » */
const show = (entries: ManuscriptEntry[]): string =>
	entries
		.map(({ id, children }) =>
			children.length > 0 ? `${id}(${show(children)})` : id,
		)
		.join(" ");

describe("structure du manuscrit", () => {
	it.each<[Position, string]>([
		[{ place: "end" }, "a b(c(d) e) f n"],
		[{ place: "before", id: "a" }, "n a b(c(d) e) f"],
		[{ place: "after", id: "d" }, "a b(c(d n) e) f"],
		[{ place: "inside", id: "b" }, "a b(c(d) e n) f"],
		[{ place: "inside", id: "a" }, "a(n) b(c(d) e) f"],
	])("insère %j", (position, expected) => {
		expect(show(insertEntry(MANUSCRIPT, "n", position).story)).toBe(expected);
	});

	it.each<[string, Position, string]>([
		["b", { place: "end" }, "a f b(c(d) e)"],
		["b", { place: "before", id: "a" }, "b(c(d) e) a f"],
		["c", { place: "after", id: "f" }, "a b(e) f c(d)"],
		["e", { place: "inside", id: "d" }, "a b(c(d(e))) f"],
		["e", { place: "before", id: "c" }, "a b(e c(d)) f"],
		["c", { place: "before", id: "c" }, "a b(c(d) e) f"],
	])("déplace %s : %j", (id, position, expected) => {
		expect(show(moveEntry(MANUSCRIPT, id, position).story)).toBe(expected);
	});

	it.each<[string, Direction, string]>([
		["b", "up", "b(c(d) e) a f"],
		["b", "down", "a f b(c(d) e)"],
		["b", "indent", "a(b(c(d) e)) f"],
		["c", "outdent", "a b(e) c(d) f"],
		["d", "outdent", "a b(c d e) f"],
		["a", "up", "a b(c(d) e) f"],
		["a", "indent", "a b(c(d) e) f"],
		["a", "outdent", "a b(c(d) e) f"],
		["e", "down", "a b(c(d) e) f"],
	])("déplace %s d'un cran : %s", (id, direction, expected) => {
		expect(show(shiftEntry(MANUSCRIPT, id, direction).story)).toBe(expected);
	});

	it("refuse un déplacement dans sa propre descendance", () => {
		expect(() =>
			moveEntry(MANUSCRIPT, "b", { place: "inside", id: "d" }),
		).toThrow();
	});

	it("refuse un document absent, ou déjà listé", () => {
		const gone = { place: "after", id: "x" } as const;
		expect(() => moveEntry(MANUSCRIPT, "a", gone)).toThrow(MissingEntryError);
		expect(() => insertEntry(MANUSCRIPT, "n", gone)).toThrow(MissingEntryError);
		expect(() => trashEntry(MANUSCRIPT, "t")).toThrow(MissingEntryError);
		expect(() => restoreEntry(MANUSCRIPT, "a")).toThrow(MissingEntryError);
		expect(() => shiftEntry(MANUSCRIPT, "t", "up")).toThrow(MissingEntryError);
		expect(() => insertEntry(MANUSCRIPT, "u", { place: "end" })).toThrow();
	});

	it("met à la corbeille puis restaure avec les enfants", () => {
		const trashed = trashEntry(MANUSCRIPT, "c");
		expect(show(trashed.story)).toBe("a b(e) f");
		expect(show(trashed.trash)).toBe("t(u) c(d)");
		const restored = restoreEntry(trashed, "c");
		expect(show(restored.story)).toBe("a b(e) f c(d)");
		expect(show(restored.trash)).toBe("t(u)");
		expect(show(restoreEntry(trashed, "d").trash)).toBe("t(u) c");
	});

	it("retire des entrées en gardant leurs enfants", () => {
		const { story, trash } = removeEntries(MANUSCRIPT, ["b", "d", "t"]);
		expect(show(story)).toBe("a c e f");
		expect(show(trash)).toBe("u");
	});

	it("conserve tous les identifiants, quelles que soient les opérations", () => {
		// Générateur pseudo-aléatoire fixe : un échec est reproductible.
		let seed = 42;
		const random = (max: number) => {
			seed = (seed * 1103515245 + 12345) % 2 ** 31;
			return Math.floor((seed / 2 ** 31) * max);
		};
		const pick = <T>(items: readonly T[]): T => items[random(items.length)];
		const sorted = ({ story, trash }: Manuscript) =>
			entryIds([...story, ...trash]).sort();

		let manuscript = MANUSCRIPT;
		const expected = sorted(MANUSCRIPT);
		for (let i = 0; i < 5000; i++) {
			const before = manuscript;
			const copy = JSON.stringify(before);
			const all = sorted(before);
			const position: Position =
				random(5) === 0
					? { place: "end" }
					: { place: pick(["before", "after", "inside"]), id: pick(all) };
			const operation = random(expected.length < 40 ? 5 : 4);
			try {
				if (operation === 0) {
					manuscript = moveEntry(before, pick(all), position);
				} else if (operation === 1) {
					const direction = pick(["up", "down", "indent", "outdent"] as const);
					manuscript = shiftEntry(before, pick(all), direction);
				} else if (operation === 2) {
					manuscript = trashEntry(before, pick(all));
				} else if (operation === 3) {
					manuscript = restoreEntry(before, pick(all));
				} else {
					manuscript = insertEntry(before, `n${i}`, position);
					expected.push(`n${i}`);
					expected.sort();
				}
			} catch {
				// Opération impossible : rien ne doit avoir changé.
				expect(manuscript).toBe(before);
			}
			expect(JSON.stringify(before)).toBe(copy);
			expect(sorted(manuscript)).toEqual(expected);
		}
		expect(expected).toHaveLength(40);
	});
});
