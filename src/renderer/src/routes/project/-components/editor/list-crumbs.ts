import { BOOKS_DIRECTORY, NOTES_DIRECTORY } from "@shared/project";

import type { Book, ManuscriptNode } from "@/routes/project/-hooks/use-books";
import type { NoteCategory } from "@/routes/project/-hooks/use-notes";

export type Crumb = {
	/** Chemin du fichier ou du dossier, "" pour la racine du projet. */
	path: string;
	title: string;
};

/** Ancêtres d'un document puis lui-même, vide s'il n'est pas dans la liste. */
export function findBranch(
	nodes: ManuscriptNode[],
	path: string,
): ManuscriptNode[] {
	for (const node of nodes) {
		if (node.filePath === path) return [node];
		const branch = findBranch(node.children, path);
		if (branch.length > 0) return [node, ...branch];
	}
	return [];
}

/**
 * Place d'un document dans le projet, de la racine jusqu'à lui. Un tome n'est
 * donné que si le projet en a plusieurs. La structure du tome et le document
 * sont lus séparément : celui-ci peut ne pas encore (ou jamais) y figurer.
 */
export function listCrumbs(
	document: Crumb,
	project: { title: string; books: Book[]; noteCategories: NoteCategory[] },
): Crumb[] {
	const { books, noteCategories } = project;
	const crumbs = [{ path: "", title: project.title }];
	const [root, folder, ...rest] = document.path.split("/");
	const path = `${root}/${folder}`;

	if (root === BOOKS_DIRECTORY && rest.length > 0) {
		const book = books.find(({ name }) => name === folder);
		if (books.length > 1) crumbs.push({ path, title: book?.title ?? folder });
		const branch = book
			? findBranch([...book.nodes, ...book.trash], document.path)
			: [];
		if (branch.length > 0) {
			const nodes = branch.map(({ filePath, title }) => ({
				path: filePath,
				title,
			}));
			return [...crumbs, ...nodes];
		}
	}
	if (root === NOTES_DIRECTORY && rest.length > 0) {
		const category = noteCategories.find(({ name }) => name === folder);
		crumbs.push({ path, title: category?.title ?? folder });
	}
	return [...crumbs, { path: document.path, title: document.title }];
}
