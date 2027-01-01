import { lstat, readdir } from "node:fs/promises";
import { join, relative } from "node:path";

import type { DirectoryEntry } from "../preload/project-fs";
import { entryType } from "./entry-type";

// Créés par l'OS, parfois du seul fait de regarder le dossier.
const OS_FILES = new Set([".DS_Store", "Thumbs.db"]);

/**
 * Tout ce que contient un dossier, sous-dossiers, fichiers cachés et liens
 * compris, par ordre de chemin. Un lien n'est pas suivi.
 */
export async function listDirectory(root: string): Promise<DirectoryEntry[]> {
	const entries: DirectoryEntry[] = [];
	const visit = async (dir: string): Promise<void> => {
		for (const entry of await readdir(dir, { withFileTypes: true })) {
			if (OS_FILES.has(entry.name)) continue;
			const absolute = join(dir, entry.name);
			const path = relative(root, absolute).split(/[\\/]/).join("/");
			if ((await entryType(absolute, entry)).isDirectory()) {
				entries.push({ path, isDirectory: true, version: "" });
				await visit(absolute);
			} else {
				const { size, mtimeMs } = await lstat(absolute);
				const version = `${size}-${mtimeMs}`;
				entries.push({ path, isDirectory: false, version });
			}
		}
	};
	await visit(root);
	return entries.sort((a, b) => (a.path < b.path ? -1 : 1));
}
