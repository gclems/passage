import {
	createDocumentId,
	documentFile,
	documentKey,
	type Manuscript,
	parseManuscript,
	readTitleComments,
	stringifyManuscript,
} from "@shared/manuscript";
import {
	entryIds,
	insertEntry,
	type Position,
	removeEntries,
} from "@shared/manuscript-operations";
import { parseMarkdown, setDocumentTitle } from "@shared/markdown";
import { bookPath, MANUSCRIPT_FILE } from "@shared/project";
import { projectFsErrorCode } from "@shared/project-fs-error";

import {
	enqueue,
	trashDocumentFile,
} from "@/routes/project/-hooks/save-documents";
import type { NodeType } from "@/routes/project/-hooks/use-books";
import { useProjectTreeStore } from "@/stores/project-tree";

// Opérations sur les documents d'un tome. Chacune repart du manuscript.yaml du
// disque, et passe par la même file que les enregistrements : rien ne peut
// écrire le même fichier entre sa lecture et son écriture.

/** manuscript.yaml invalide, ou impossible à réécrire sans perte. */
export class ManuscriptFormatError extends Error {
	constructor(cause: unknown) {
		super("manuscript.yaml ne peut pas être modifié", { cause });
		this.name = "ManuscriptFormatError";
	}
}

/** En-tête d'un document invalide : son titre ne peut pas être changé. */
export class DocumentHeaderError extends Error {
	constructor(path: string, cause: unknown) {
		super(`En-tête invalide : ${path}`, { cause });
		this.name = "DocumentHeaderError";
	}
}

/** Contenu du manuscript.yaml d'un tome, vide s'il n'existe pas encore. */
export async function readManuscriptFile(book: string): Promise<string> {
	try {
		return await window.api.projectFs.readFile(bookPath(book, MANUSCRIPT_FILE));
	} catch (error) {
		if (projectFsErrorCode(error) === "notFound") return "";
		throw error;
	}
}

/** Titre sur une seule ligne, vide s'il n'y a rien à garder. */
export function cleanTitle(title: string): string {
	return title.replace(/[\p{Cc}\u2028\u2029]+/gu, " ").trim();
}

/**
 * Exécute une opération dans la file, puis relit l'arbre : sous Linux, le
 * watcher rate les changements d'un fichier déjà remplacé. Elle appelle
 * checkOpen juste avant chaque écriture, qui sinon irait dans le projet suivant.
 */
export async function runOperation<T>(
	operation: (checkOpen: () => void) => Promise<T>,
): Promise<T> {
	const { session } = useProjectTreeStore.getState();
	const isOpen = () => useProjectTreeStore.getState().session === session;
	const checkOpen = () => {
		if (!isOpen()) throw new Error("Le projet a été fermé");
	};
	try {
		return await enqueue(() => {
			checkOpen();
			return operation(checkOpen);
		});
	} finally {
		if (isOpen()) {
			try {
				const tree = await window.api.projectFs.readTree();
				if (isOpen()) useProjectTreeStore.getState().setTree(tree);
			} catch (error) {
				console.error(error);
			}
		}
	}
}

/** Titres des documents d'un tome, tels qu'ils sont dans leurs fichiers. */
async function readTitles(
	book: string,
	ids: string[],
	content: string,
): Promise<Map<string, string>> {
	const comments = readTitleComments(content);
	const titles = new Map<string, string>();
	await Promise.all(
		ids.map(async (id) => {
			try {
				const { meta } = parseMarkdown(
					await window.api.projectFs.readFile(bookPath(book, documentFile(id))),
				);
				const title = meta.get("title");
				if (typeof title === "string") titles.set(id, title);
			} catch {
				// Fichier absent ou illisible : son commentaire est la seule trace du titre.
				const title = comments.get(id);
				if (title) titles.set(id, title);
			}
		}),
	);
	return titles;
}

/**
 * Applique un changement au manuscrit du disque. Renvoie le fichier à écrire,
 * ou null s'il n'y a rien à changer. titles : documents qui n'existent pas encore.
 */
async function prepareManuscript(
	book: string,
	change: (manuscript: Manuscript) => Manuscript,
	titles: [string, string][] = [],
): Promise<string | null> {
	const content = await readManuscriptFile(book);
	let previous: Manuscript;
	try {
		previous = parseManuscript(content);
	} catch (error) {
		throw new ManuscriptFormatError(error);
	}
	const next = change(previous);
	if (next === previous) return null;
	const ids = entryIds([...next.story, ...next.trash]);
	const allTitles = new Map([
		...(await readTitles(book, ids, content)),
		...titles,
	]);
	try {
		return stringifyManuscript(next, allTitles, content);
	} catch (error) {
		throw new ManuscriptFormatError(error);
	}
}

/** Change la structure d'un tome. Rien n'est écrit si change lève une erreur. */
export function updateManuscript(
	book: string,
	change: (manuscript: Manuscript) => Manuscript,
): Promise<void> {
	return runOperation(async (checkOpen) => {
		const content = await prepareManuscript(book, change);
		if (content === null) return;
		checkOpen();
		await window.api.projectFs.writeFile(
			bookPath(book, MANUSCRIPT_FILE),
			content,
		);
	});
}

/** Crée un document vide dans un tome, et renvoie son chemin. */
export function createDocument(
	book: string,
	{ title, type }: { title: string; type: NodeType },
	position: Position,
): Promise<string> {
	return runOperation(async (checkOpen) => {
		// Un identifiant déjà pris est refusé par insertEntry et par createFile.
		const id = createDocumentId();
		const content = await prepareManuscript(
			book,
			(manuscript) => insertEntry(manuscript, id, position),
			[[id, title]],
		);
		const path = bookPath(book, documentFile(id));
		checkOpen();
		// D'abord le fichier : si l'écriture du manuscrit échoue ensuite, le
		// document apparaît dans « Non classés ».
		await window.api.projectFs.createFile(
			path,
			setDocumentTitle(`---\ntype: ${type}\n---\n`, title),
		);
		checkOpen();
		if (content !== null) {
			await window.api.projectFs.writeFile(
				bookPath(book, MANUSCRIPT_FILE),
				content,
			);
		}
		return path;
	});
}

/**
 * À appeler dans runOperation. Change le titre d'un document, dans son en-tête. Son texte, même en cours de
 * saisie, n'est pas concerné. Ne fait rien si le titre est vide.
 */
export async function renameDocument(
	path: string,
	title: string,
	checkOpen: () => void,
): Promise<void> {
	const clean = cleanTitle(title);
	if (clean === "") return;
	const content = await window.api.projectFs.readFile(path);
	if (parseMarkdown(content).meta.get("title") === clean) return;
	let written: string;
	try {
		written = setDocumentTitle(content, clean);
	} catch (error) {
		throw new DocumentHeaderError(path, error);
	}
	checkOpen();
	await window.api.projectFs.writeFile(path, written);
}

/** Change le titre d'un document d'un tome, et son commentaire dans manuscript.yaml. */
export function renameManuscriptDocument(
	book: string,
	id: string,
	title: string,
): Promise<void> {
	return runOperation(async (checkOpen) => {
		await renameDocument(bookPath(book, documentFile(id)), title, checkOpen);
		try {
			await refreshTitleComments(book, checkOpen);
		} catch (error) {
			// Le titre qui fait foi est écrit : le commentaire suivra à la
			// prochaine opération de structure.
			console.error(error);
		}
	});
}

/**
 * Met à jour les seuls commentaires de manuscript.yaml. Un fichier d'une autre
 * forme que la nôtre n'est pas touché : renommer ne doit pas le convertir.
 */
async function refreshTitleComments(
	book: string,
	checkOpen: () => void,
): Promise<void> {
	const content = await readManuscriptFile(book);
	const manuscript = parseManuscript(content);
	const comments = readTitleComments(content);
	if (stringifyManuscript(manuscript, comments, content) !== content) return;
	const ids = entryIds([...manuscript.story, ...manuscript.trash]);
	const written = stringifyManuscript(
		manuscript,
		await readTitles(book, ids, content),
		content,
	);
	if (written === content) return;
	checkOpen();
	await window.api.projectFs.writeFile(
		bookPath(book, MANUSCRIPT_FILE),
		written,
	);
}

/** Retire de la liste un document dont le fichier n'existe pas. */
export function removeMissingDocument(book: string, id: string): Promise<void> {
	return runOperation(async (checkOpen) => {
		// Le fichier a pu revenir depuis l'affichage.
		if (!(await isMissing(bookPath(book, documentFile(id))))) return;
		const content = await prepareManuscript(book, (manuscript) =>
			removeEntries(manuscript, [id]),
		);
		if (content === null) return;
		checkOpen();
		await window.api.projectFs.writeFile(
			bookPath(book, MANUSCRIPT_FILE),
			content,
		);
	});
}

async function isMissing(path: string): Promise<boolean> {
	try {
		await window.api.projectFs.readFile(path);
		return false;
	} catch (error) {
		return projectFsErrorCode(error) === "notFound";
	}
}

/**
 * Envoie à la corbeille de l'OS les fichiers des documents de la corbeille du
 * tome, parmi ids : ceux que l'utilisateur a vus. Renvoie les identifiants de
 * ceux qui n'ont pas pu l'être, et y restent.
 */
export function emptyTrash(
	book: string,
	ids: string[],
): Promise<{ failed: string[] }> {
	return runOperation(async (checkOpen) => {
		// Avant de supprimer quoi que ce soit : le manuscrit pourra être écrit.
		const removed: string[] = [];
		let trash: string[] = [];
		const storyKeys = new Set<string>();
		await prepareManuscript(book, (manuscript) => {
			trash = entryIds(manuscript.trash).filter((id) => ids.includes(id));
			for (const id of entryIds(manuscript.story)) {
				storyKeys.add(documentKey(id));
			}
			return removeEntries(manuscript, trash);
		});

		const failed: string[] = [];
		for (const id of trash) {
			const path = bookPath(book, documentFile(id));
			checkOpen();
			try {
				// « Chapitre » et « chapitre » peuvent être le même fichier, encore
				// utilisé par le manuscrit.
				const isDeleted =
					!storyKeys.has(documentKey(id)) && (await trashDocumentFile(path));
				(isDeleted ? removed : failed).push(id);
			} catch (error) {
				if (await isMissing(path)) {
					removed.push(id);
				} else {
					console.error(error);
					failed.push(id);
				}
			}
		}
		if (removed.length === 0) return { failed };

		const content = await prepareManuscript(book, (manuscript) => {
			// Restauré ailleurs entre-temps : l'entrée reste, signalée introuvable.
			const current = new Set(entryIds(manuscript.trash));
			return removeEntries(
				manuscript,
				removed.filter((id) => current.has(id)),
			);
		});
		if (content !== null) {
			checkOpen();
			await window.api.projectFs.writeFile(
				bookPath(book, MANUSCRIPT_FILE),
				content,
			);
		}
		return { failed };
	});
}
