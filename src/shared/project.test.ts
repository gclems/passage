import { expect, it } from "vitest";

import { projectFileName, projectFolderName } from "./project";

it.each([
	["/home/a/Mon roman/b.passage", "b.passage", "Mon roman"],
	["/home/a/b\\c.passage", "b\\c.passage", "a"],
	["C:\\Livres\\Mon roman\\b.passage", "b.passage", "Mon roman"],
	["C:/Livres/b.passage", "b.passage", "Livres"],
	["\\\\serveur\\partage\\b.passage", "b.passage", "partage"],
])("nom du fichier et du dossier de %s", (path, file, folder) => {
	expect(projectFileName(path)).toBe(file);
	expect(projectFolderName(path)).toBe(folder);
});
