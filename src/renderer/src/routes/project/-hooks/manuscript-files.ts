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
import { setYamlText } from "@shared/yaml-text";

import {
	isMissing,
	renameDocument,
	runOperation,
} from "@/routes/project/-hooks/document-files";
import {
	saveBeforeTrash,
	trashPath,
} from "@/routes/project/-hooks/save-documents";
import type { NodeType } from "@/routes/project/-hooks/use-books";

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

/** manuscript.yaml n'a pas cessé de changer pendant l'opération. */
export class ManuscriptChangedError extends Error {
	constructor() {
		super("manuscript.yaml change sans arrêt");
		this.name = "ManuscriptChangedError";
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
				if (meta.errors.length > 0) throw meta.errors[0];
				const title = meta.get("title");
				if (typeof title === "string") titles.set(id, title);
			} catch {
				// Fichier absent ou en-tête illisible : son commentaire est la seule
				// trace du titre.
				const title = comments.get(id);
				if (title) titles.set(id, title);
			}
		}),
	);
	return titles;
}

// Nombre de versions successives du fichier qu'on accepte de traiter.
const MAX_ATTEMPTS = 5;

/**
 * Écrit le manuscript.yaml que prepare tire du contenu actuel (null : rien à
 * écrire). Préparer prend du temps : si le fichier a changé entre-temps, on
 * recommence sur la nouvelle version plutôt que de l'écraser.
 */
async function writeManuscript(
	book: string,
	checkOpen: () => void,
	prepare: (content: string) => Promise<string | null>,
): Promise<void> {
	let content = await readManuscriptFile(book);
	for (let attempt = 0; attempt < MAX_ATTEMPTS; attempt++) {
		const written = await prepare(content);
		if (written === null || written === content) return;
		const current = await readManuscriptFile(book);
		if (current === content) {
			checkOpen();
			await window.api.projectFs.writeFile(
				bookPath(book, MANUSCRIPT_FILE),
				written,
			);
			return;
		}
		content = current;
	}
	throw new ManuscriptChangedError();
}

function parseContent(content: string): Manuscript {
	try {
		return parseManuscript(content);
	} catch (error) {
		throw new ManuscriptFormatError(error);
	}
}

/**
 * Applique un changement de structure au contenu d'un manuscript.yaml. Renvoie
 * null s'il n'y a rien à changer. titles : documents qui n'existent pas encore.
 */
async function applyChange(
	book: string,
	content: string,
	change: (manuscript: Manuscript) => Manuscript,
	titles: [string, string][] = [],
): Promise<string | null> {
	const previous = parseContent(content);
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

/**
 * Change la structure d'un tome. Rien n'est écrit si change lève une erreur.
 * change peut être rappelée, si le fichier est modifié ailleurs en même temps.
 */
export function updateManuscript(
	book: string,
	change: (manuscript: Manuscript) => Manuscript,
): Promise<void> {
	return runOperation((checkOpen) =>
		writeManuscript(book, checkOpen, (content) =>
			applyChange(book, content, change),
		),
	);
}

/** Change le titre d'un tome. Son dossier garde son nom. */
export function renameBook(book: string, title: string): Promise<void> {
	return runOperation(async (checkOpen) => {
		// Échoue si le dossier a disparu : écrire manuscript.yaml le recréerait.
		await window.api.projectFs.listDirectory(bookPath(book));
		await writeManuscript(book, checkOpen, async (content) => {
			try {
				return setYamlText(content, "title", title);
			} catch (error) {
				throw new ManuscriptFormatError(error);
			}
		});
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
		const path = bookPath(book, documentFile(id));
		let isCreated = false;
		await writeManuscript(book, checkOpen, async (content) => {
			const written = await applyChange(
				book,
				content,
				(manuscript) => insertEntry(manuscript, id, position),
				[[id, title]],
			);
			// Avant le manuscrit : si son écriture échoue ensuite, le document
			// apparaît dans « Non classés ».
			if (!isCreated) {
				checkOpen();
				await window.api.projectFs.createFile(
					path,
					setDocumentTitle(`---\ntype: ${type}\n---\n`, title),
				);
				isCreated = true;
			}
			return written;
		});
		return path;
	});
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
function refreshTitleComments(
	book: string,
	checkOpen: () => void,
): Promise<void> {
	return writeManuscript(book, checkOpen, async (content) => {
		const manuscript = parseManuscript(content);
		const comments = readTitleComments(content);
		if (stringifyManuscript(manuscript, comments, content) !== content) {
			return null;
		}
		const ids = entryIds([...manuscript.story, ...manuscript.trash]);
		const titles = await readTitles(book, ids, content);
		return stringifyManuscript(manuscript, titles, content);
	});
}

/** Retire de la liste un document dont le fichier n'existe pas. */
export function removeMissingDocument(book: string, id: string): Promise<void> {
	return runOperation((checkOpen) =>
		writeManuscript(book, checkOpen, async (content) => {
			const written = await applyChange(book, content, (manuscript) =>
				removeEntries(manuscript, [id]),
			);
			// Le fichier a pu revenir depuis l'affichage.
			return (await isMissing(bookPath(book, documentFile(id))))
				? written
				: null;
		}),
	);
}

export type EmptyTrashResult = {
	/** Documents qui n'ont pas pu être supprimés, et restent dans la corbeille. */
	failed: string[];
	/** Gardés aussi : sur certains disques, leur fichier sert au manuscrit. */
	shared: string[];
};

/**
 * Envoie à la corbeille de l'OS les fichiers des documents de la corbeille du
 * tome, parmi ids : ceux que l'utilisateur a vus.
 */
export function emptyTrash(
	book: string,
	ids: string[],
): Promise<EmptyTrashResult> {
	return runOperation(async (checkOpen) => {
		const content = await readManuscriptFile(book);
		const trash = entryIds(parseContent(content).trash).filter((id) =>
			ids.includes(id),
		);
		// Avant de supprimer quoi que ce soit : le manuscrit pourra être écrit.
		await applyChange(book, content, (manuscript) =>
			removeEntries(manuscript, trash),
		);

		const removed: string[] = [];
		const result: EmptyTrashResult = { failed: [], shared: [] };
		for (const id of trash) {
			const path = bookPath(book, documentFile(id));
			try {
				if (!(await saveBeforeTrash(path))) {
					result.failed.push(id);
					continue;
				}
				// Relu à chaque fois : il a pu être restauré hors de Passage.
				const use = findUse(await readManuscriptFile(book), id);
				if (use === "story") continue;
				if (use === "shared") {
					result.shared.push(id);
					continue;
				}
				const isDeleted = await trashPath(path, checkOpen);
				(isDeleted ? removed : result.failed).push(id);
			} catch (error) {
				// Projet fermé : ne plus rien lire ni supprimer.
				checkOpen();
				if (await isMissing(path)) {
					removed.push(id);
				} else {
					console.error(error);
					result.failed.push(id);
				}
			}
		}
		if (removed.length === 0) return result;

		await writeManuscript(book, checkOpen, (content) =>
			applyChange(book, content, (manuscript) => {
				// Restauré ailleurs entre-temps : l'entrée reste, signalée introuvable.
				const current = new Set(entryIds(manuscript.trash));
				return removeEntries(
					manuscript,
					removed.filter((id) => current.has(id)),
				);
			}),
		);
		return result;
	});
}

/**
 * Ce que désigne un document de la corbeille : trash s'il y est toujours seul,
 * shared si « Chapitre » et « chapitre » peuvent être le même fichier, utilisé
 * par le manuscrit, story s'il n'est plus dans la corbeille.
 */
function findUse(content: string, id: string): "trash" | "shared" | "story" {
	const { story, trash } = parseManuscript(content);
	if (!entryIds(trash).includes(id)) return "story";
	const key = documentKey(id);
	return entryIds(story).some((other) => documentKey(other) === key)
		? "shared"
		: "trash";
}
