import { expect, it } from "vitest";

import { projectFileName } from "./project";

it.each([
	["/home/a/Mon roman/b.passage", "b.passage"],
	["/home/a/b\\c.passage", "b\\c.passage"],
	["C:\\Livres\\Mon roman\\b.passage", "b.passage"],
	["C:/Livres/b.passage", "b.passage"],
	["\\\\serveur\\partage\\b.passage", "b.passage"],
])("nom du fichier de %s", (path, expected) => {
	expect(projectFileName(path)).toBe(expected);
});
