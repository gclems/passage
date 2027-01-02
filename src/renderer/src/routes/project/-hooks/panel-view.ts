import { createFinder, foldText } from "@shared/text-search";

import { findBranch } from "@/routes/project/-components/editor/list-crumbs";
import { categoryPath } from "@/routes/project/-hooks/note-files";
import type { Book } from "@/routes/project/-hooks/use-books";
import type { NoteCategory } from "@/routes/project/-hooks/use-notes";

/** Liste montrée dans le panneau du projet. */
export type PanelView = "manuscript" | "notes" | "unclassified" | "trash";

/** Endroit du panneau où se trouve un document. */
type Place = {
	view: PanelView;
	/** Nom de son tome, null pour une note. */
	book: string | null;
	/** Chemins des lignes à déplier pour le voir. */
	ancestors: string[];
};

/** null si le document n'est dans aucune liste, ou pas encore. */
export function findPlace(
	path: string,
	books: Book[],
	categories: NoteCategory[],
): Place | null {
	for (const { name: book, nodes, unclassified, trash } of books) {
		const branch = findBranch(nodes, path);
		if (branch.length > 0) {
			const ancestors = branch.slice(0, -1).map(({ filePath }) => filePath);
			return { view: "manuscript", book, ancestors };
		}
		if (unclassified.some(({ filePath }) => filePath === path)) {
			return { view: "unclassified", book, ancestors: [] };
		}
		if (findBranch(trash, path).length > 0) {
			return { view: "trash", book, ancestors: [] };
		}
	}
	const category = categories.find(({ notes }) =>
		notes.some(({ filePath }) => filePath === path),
	);
	if (!category) return null;
	return {
		view: "notes",
		book: null,
		ancestors: [categoryPath(category.name)],
	};
}

/** Liste à montrer : le manuscrit à la place d'une liste devenue vide. */
export function availableView(view: PanelView, book: Book | null): PanelView {
	if (view !== "unclassified" && view !== "trash") return view;
	return book && book[view].length > 0 ? view : "manuscript";
}

type TitleNode = { filePath: string; title: string; children?: TitleNode[] };

/**
 * Chemins des titres qui contiennent la saisie, sans tenir compte de la casse
 * ni des accents, et de leurs ancêtres. null si la saisie est vide : tout est
 * à montrer.
 */
export function filterTitles(
	nodes: TitleNode[],
	text: string,
): ReadonlySet<string> | null {
	const find = createFinder({
		text: text.trim(),
		wholeWord: false,
		exact: false,
	});
	if (!find) return null;
	const paths = new Set<string>();
	const visit = ({ filePath, title, children = [] }: TitleNode): boolean => {
		const hasMatch = children.map(visit).includes(true);
		const folded = foldText(title, { exact: false, syntax: false });
		if (!hasMatch && find(folded).length === 0) return false;
		paths.add(filePath);
		return true;
	};
	nodes.forEach(visit);
	return paths;
}
