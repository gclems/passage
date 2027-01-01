import { toFileName } from "@shared/file-name";
import { parseMarkdown } from "@shared/markdown";
import { NOTE_CATEGORY_FILE, NOTES_DIRECTORY } from "@shared/project";
import { setNoteCategoryTitle } from "@shared/project-config";
import { projectFsErrorCode } from "@shared/project-fs-error";
import { stringify } from "yaml";

import {
	isMissing,
	renameDocument,
	runOperation,
} from "@/routes/project/-hooks/document-files";
import {
	saveBeforeTrash,
	trashPath,
} from "@/routes/project/-hooks/save-documents";

// Opérations sur les notes et leurs catégories, dans la même file que les
// enregistrements. Une catégorie est désignée par le nom de son dossier.

type DirectoryEntry = Awaited<
	ReturnType<Window["api"]["projectFs"]["listDirectory"]>
>[number];

/** config.yaml invalide : le titre de la catégorie ne peut pas être changé. */
export class CategoryConfigError extends Error {
	constructor(cause: unknown) {
		super("config.yaml ne peut pas être modifié", { cause });
		this.name = "CategoryConfigError";
	}
}

/** La catégorie ne contient plus ce que l'utilisateur a accepté de supprimer. */
export class CategoryChangedError extends Error {
	constructor() {
		super("Le contenu de la catégorie a changé");
		this.name = "CategoryChangedError";
	}
}

/** Un texte à supprimer n'a pas pu être enregistré d'abord. */
export class UnsavedTextError extends Error {
	constructor() {
		super("Un texte n'a pas pu être enregistré");
		this.name = "UnsavedTextError";
	}
}

/** Chemin d'une catégorie ou, avec file, d'un de ses fichiers. */
export function categoryPath(category: string, file?: string): string {
	const dir = `${NOTES_DIRECTORY}/${category}`;
	return file ? `${dir}/${file}` : dir;
}

/** Éléments directement dans un dossier. */
async function listNames(path: string): Promise<string[]> {
	const entries = await window.api.projectFs.listDirectory(path);
	return entries.map(({ path }) => path).filter((name) => !name.includes("/"));
}

/** Crée une note vide, et renvoie son chemin. */
export function createNote(category: string, title: string): Promise<string> {
	return runOperation(async (checkOpen) => {
		const taken: string[] = [];
		for (const name of await listNames(categoryPath(category))) {
			if (!/\.md$/i.test(name)) continue;
			taken.push(name.slice(0, -".md".length));
			// Une note plus ancienne peut avoir un id différent de son nom.
			taken.push(await readNoteId(categoryPath(category, name)));
		}
		const id = toFileName(title, taken, "note");
		const path = categoryPath(category, `${id}.md`);
		const meta = stringify({ id, title }, { lineWidth: 0 });
		checkOpen();
		await window.api.projectFs.createFile(path, `---\n${meta}---\n`);
		return path;
	});
}

/** id de l'en-tête d'une note, "" s'il est absent ou illisible. */
async function readNoteId(path: string): Promise<string> {
	try {
		const { meta } = parseMarkdown(await window.api.projectFs.readFile(path));
		return String(meta.get("id") ?? "");
	} catch {
		return "";
	}
}

export function renameNote(path: string, title: string): Promise<void> {
	return runOperation((checkOpen) => renameDocument(path, title, checkOpen));
}

/** Envoie le fichier d'une note à la corbeille de l'OS. */
export function deleteNote(path: string): Promise<boolean> {
	return runOperation(async (checkOpen) => {
		if (!(await saveBeforeTrash(path))) throw new UnsavedTextError();
		try {
			if (!(await trashPath(path, checkOpen))) throw new UnsavedTextError();
		} catch (error) {
			checkOpen();
			// Déjà supprimée ailleurs : il n'y a plus rien à faire.
			if (error instanceof UnsavedTextError || !(await isMissing(path))) {
				throw error;
			}
		}
		return true;
	});
}

/** Crée une catégorie vide, et renvoie le nom de son dossier. */
export function createCategory(title: string): Promise<string> {
	return runOperation(async (checkOpen) => {
		const taken = await listNames(NOTES_DIRECTORY).catch((error) => {
			if (projectFsErrorCode(error) === "notFound") return [];
			throw error;
		});
		const category = toFileName(title, taken, "category");
		checkOpen();
		await window.api.projectFs.createDirectory(categoryPath(category));
		checkOpen();
		await window.api.projectFs.createFile(
			categoryPath(category, NOTE_CATEGORY_FILE),
			setNoteCategoryTitle("", title),
		);
		return category;
	});
}

/** Change le titre d'une catégorie. Son dossier garde son nom. */
export function renameCategory(category: string, title: string): Promise<void> {
	return runOperation(async (checkOpen) => {
		// Échoue si le dossier a disparu : écrire config.yaml le recréerait.
		await window.api.projectFs.listDirectory(categoryPath(category));
		const path = categoryPath(category, NOTE_CATEGORY_FILE);
		const content = await window.api.projectFs.readFile(path).catch((error) => {
			if (projectFsErrorCode(error) === "notFound") return "";
			throw error;
		});
		let written: string;
		try {
			written = setNoteCategoryTitle(content, title);
		} catch (error) {
			throw new CategoryConfigError(error);
		}
		if (written === content) return;
		checkOpen();
		await window.api.projectFs.writeFile(path, written);
	});
}

/**
 * Tout ce que contient une catégorie, à montrer avant de la supprimer. Ses
 * textes sont d'abord enregistrés, pour que le contenu ne change plus ensuite.
 */
export function inspectCategory(category: string): Promise<DirectoryEntry[]> {
	return runOperation(async (checkOpen) => {
		const path = categoryPath(category);
		if (!(await saveBeforeTrash(path))) throw new UnsavedTextError();
		checkOpen();
		return window.api.projectFs.listDirectory(path);
	});
}

/**
 * Envoie le dossier d'une catégorie à la corbeille de l'OS. Rien n'est supprimé
 * s'il ne contient pas exactement expected, renvoyé par inspectCategory.
 */
export function deleteCategory(
	category: string,
	expected: DirectoryEntry[],
): Promise<boolean> {
	return runOperation(async (checkOpen) => {
		const path = categoryPath(category);
		if (!(await saveBeforeTrash(path))) throw new UnsavedTextError();
		checkOpen();
		const entries = await window.api.projectFs.listDirectory(path);
		checkOpen();
		if (JSON.stringify(entries) !== JSON.stringify(expected)) {
			throw new CategoryChangedError();
		}
		if (!(await trashPath(path, checkOpen))) throw new UnsavedTextError();
		return true;
	});
}
