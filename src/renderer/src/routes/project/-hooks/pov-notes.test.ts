import { expect, it } from "vitest";

import { findPovNote, povCategories } from "@/routes/project/-hooks/pov-notes";

const category = (name: string, ids: string[]) => ({
	name,
	title: name.toUpperCase(),
	notes: ids.map((id, index) => ({
		filePath: `notes/${name}/${index}.md`,
		title: `Note ${id}`,
		id,
		body: "",
	})),
});
const references = (categories: ReturnType<typeof category>[]) =>
	povCategories(categories).map(({ name, notes }) => [
		name,
		...notes.map(({ reference }) => reference),
	]);

it("propose les personnages, ou toutes les notes s'il n'y en a pas", () => {
	const places = category("places", ["paris"]);
	expect(references([category("characters", ["alice"]), places])).toEqual([
		["characters", "characters.alice"],
	]);
	expect(references([category("characters", []), places])).toEqual([
		["places", "places.paris"],
	]);
});

it("ne propose pas une note sans identifiant, ou au même identifiant", () => {
	expect(references([category("characters", ["a", "", "a", "b c"])])).toEqual([
		["characters", "characters.a", null, null, null],
	]);
});

it("retrouve une note d'une autre catégorie", () => {
	const categories = [category("places", ["paris"])];
	expect(findPovNote(categories, "places.paris")?.title).toBe("Note paris");
	expect(findPovNote(categories, "places.rome")).toBeUndefined();
});
