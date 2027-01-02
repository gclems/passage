import { parseMarkdown, setDocumentTitle } from "@shared/markdown";
import { projectFsErrorCode } from "@shared/project-fs-error";

import { DocumentHeaderError } from "@/routes/project/-hooks/document-header";
import {
	enqueue,
	saveBeforeTrash,
} from "@/routes/project/-hooks/save-documents";
import { useDocumentFieldsStore } from "@/stores/document-fields";
import { useProjectTreeStore } from "@/stores/project-tree";

// Communs aux opérations sur le manuscrit et sur les notes.

export type DirectoryEntry = Awaited<
	ReturnType<Window["api"]["projectFs"]["listDirectory"]>
>[number];

/** Un texte à supprimer n'a pas pu être enregistré d'abord. */
export class UnsavedTextError extends Error {
	constructor() {
		super("Un texte n'a pas pu être enregistré");
		this.name = "UnsavedTextError";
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
	const { addPending } = useDocumentFieldsStore.getState();
	addPending(1);
	try {
		return await enqueue(() => {
			checkOpen();
			return operation(checkOpen);
		});
	} finally {
		addPending(-1);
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

export async function isMissing(path: string): Promise<boolean> {
	try {
		await window.api.projectFs.readFile(path);
		return false;
	} catch (error) {
		return projectFsErrorCode(error) === "notFound";
	}
}

/**
 * Tout ce que contient un dossier, à montrer avant de le supprimer. Ses textes
 * sont d'abord enregistrés, pour que le contenu ne change plus ensuite.
 */
export function inspectDirectory(path: string): Promise<DirectoryEntry[]> {
	return runOperation(async (checkOpen) => {
		if (!(await saveBeforeTrash(path))) throw new UnsavedTextError();
		checkOpen();
		return window.api.projectFs.listDirectory(path);
	});
}
