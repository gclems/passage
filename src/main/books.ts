import { mkdir, readdir, readFile, rmdir, writeFile } from "node:fs/promises";
import { join } from "node:path";

import {
	addBook,
	type BookFolder,
	type BookTarget,
	moveBook as moveInConfig,
	removeBook as removeFromConfig,
} from "@shared/books";
import { toFileName } from "@shared/file-name";
import { stringifyManuscript } from "@shared/manuscript";
import { BOOKS_DIRECTORY, MANUSCRIPT_FILE } from "@shared/project";
import { parseProjectConfig } from "@shared/project-config";
import { ProjectFsError } from "@shared/project-fs-error";

import type { DirectoryEntry } from "../preload/project-fs";
import { listDirectory } from "./list-directory";
import { writeAtomic } from "./write-atomic";

// Tomes d'un projet. À appeler dans la file du projet (runExclusive) : le
// fichier .passage y est relu juste avant d'être écrit.

export type BookProject = {
	root: string;
	/** Fichier d'entrée (.passage). */
	file: string;
	readFolders: () => Promise<BookFolder[]>;
};

/** Écrit ce que change tire du fichier .passage, s'il le change. */
async function updateConfig(
	file: string,
	change: (content: string) => string,
): Promise<void> {
	const content = await readFile(file, "utf8");
	const written = applyChange(content, change);
	if (written !== content) await writeAtomic(file, written);
}

function applyChange(
	content: string,
	change: (content: string) => string,
): string {
	try {
		return change(content);
	} catch (error) {
		if (error instanceof ProjectFsError) throw error;
		throw new ProjectFsError("invalidConfig", String(error), { cause: error });
	}
}

/** Noms déjà pris dans books/, même par un fichier. */
async function listNames(dir: string): Promise<string[]> {
	try {
		return await readdir(dir);
	} catch (error) {
		if ((error as NodeJS.ErrnoException).code === "ENOENT") return [];
		throw error;
	}
}

/** Crée un tome vide à la fin de l'ordre, et renvoie le nom de son dossier. */
export async function createBook(
	{ root, file }: BookProject,
	title: string,
): Promise<string> {
	const books = join(root, BOOKS_DIRECTORY);
	const taken = await listNames(books);
	let name = "";
	// Avant de créer quoi que ce soit : le tome pourra être listé.
	applyChange(await readFile(file, "utf8"), (content) => {
		// Un tome listé mais introuvable peut revenir : son nom est pris aussi.
		const listed = parseProjectConfig(content).books;
		name = toFileName(title, [...taken, ...listed], "book");
		return addBook(content, name);
	});

	const dir = join(books, name);
	await mkdir(books, { recursive: true });
	await mkdir(dir);
	try {
		await writeFile(
			join(dir, MANUSCRIPT_FILE),
			stringifyManuscript({ title, story: [], trash: [] }, new Map()),
			{ encoding: "utf8", flag: "wx" },
		);
	} catch (error) {
		// Échoue s'il n'est pas vide : rien n'est perdu.
		await rmdir(dir).catch((cleanupError) => console.error(cleanupError));
		throw error;
	}
	// En cas d'échec, le tome reste affiché, hors de l'ordre.
	await updateConfig(file, (content) => addBook(content, name));
	return name;
}

/** Déplace un tome dans l'ordre. */
export async function moveBook(
	{ file, readFolders }: BookProject,
	name: string,
	target: BookTarget,
): Promise<void> {
	const folders = await readFolders();
	await updateConfig(file, (content) => {
		const written = moveInConfig(content, folders, name, target);
		if (written === null) throw new ProjectFsError("notFound", name);
		return written;
	});
}

/**
 * Envoie le dossier d'un tome à la corbeille de l'OS, puis le retire de
 * l'ordre. Rien n'est supprimé s'il ne contient pas exactement expected.
 */
export async function deleteBook(
	{ root, file, readFolders }: BookProject,
	name: string,
	expected: DirectoryEntry[],
	trash: (path: string) => Promise<void>,
): Promise<void> {
	const folders = await readFolders();
	if (!folders.some((folder) => folder.name === name)) {
		throw new ProjectFsError("notFound", name);
	}
	const remove = (content: string) => removeFromConfig(content, folders, name);
	// Avant de supprimer quoi que ce soit : le tome pourra être retiré.
	applyChange(await readFile(file, "utf8"), remove);

	const dir = join(root, BOOKS_DIRECTORY, name);
	const entries = await listDirectory(dir);
	if (JSON.stringify(entries) !== JSON.stringify(expected)) {
		throw new ProjectFsError("contentChanged", name);
	}
	await trash(dir);
	try {
		await updateConfig(file, remove);
	} catch (error) {
		// Le tome est bien supprimé : il reste listé, et affiché comme introuvable.
		console.error(error);
	}
}

/** Retire de l'ordre un tome dont le dossier n'existe pas. */
export async function unlistBook(
	{ file, readFolders }: BookProject,
	name: string,
): Promise<void> {
	const folders = await readFolders();
	// Le dossier a pu revenir depuis l'affichage.
	if (folders.some((folder) => folder.name === name)) return;
	await updateConfig(file, (content) =>
		removeFromConfig(content, folders, name),
	);
}
