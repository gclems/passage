import { describe, expect, it } from "vitest";

import { rowCommand } from "./row-command";

const press = (key: string, options = {}) =>
	rowCommand({
		key,
		altKey: false,
		ctrlKey: false,
		metaKey: false,
		repeat: false,
		...options,
	});

describe("touches d'une ligne du manuscrit", () => {
	it("reconnaît les commandes", () => {
		expect(press("Delete")).toBe("trash");
		expect(press("F2")).toBe("rename");
		expect(press("Enter")).toBe("open");
		expect(press("ArrowUp", { altKey: true })).toBe("up");
		expect(press("ArrowUp")).toBeNull();
		expect(press("Delete", { ctrlKey: true })).toBeNull();
	});

	it("n'agit qu'une fois si la touche reste enfoncée", () => {
		for (const key of ["Delete", "F2", "Enter", " "]) {
			expect(press(key, { repeat: true })).toBe("none");
		}
		expect(press("ArrowUp", { altKey: true, repeat: true })).toBe("up");
	});
});
