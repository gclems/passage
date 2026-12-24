import { useCallback } from "react";

import { documentTitle, parseMarkdown } from "@shared/markdown";
import { bookPath, MANUSCRIPT_FILE } from "@shared/project";
import {
	type ManuscriptEntry,
	parseManuscriptConfig,
} from "@shared/project-config";

import { useAsyncValue } from "@/hooks/use-async-value";
import { useProject } from "@/routes/project/-hooks/use-project";
import { useActiveBookStore } from "@/stores/active-book";
import { useProjectTreeStore } from "@/stores/project-tree";

const NODE_TYPES = ["part", "chapter", "scene"] as const;

export type ManuscriptNode = {
	filePath: string;
	title: string;
	type: (typeof NODE_TYPES)[number];
	children?: ManuscriptNode[];
};

export type Book = {
	/** Nom du dossier du tome dans books/. */
	name: string;
	title: string;
	nodes: ManuscriptNode[];
};

async function readNode(filePath: string): Promise<ManuscriptNode> {
	try {
		const { meta } = parseMarkdown(
			await window.api.projectFs.readFile(filePath),
		);
		const type = meta.get("type");
		return {
			filePath,
			title: documentTitle(filePath, meta),
			type: NODE_TYPES.find((nodeType) => nodeType === type) ?? "chapter",
		};
	} catch {
		// Fichier listé mais absent ou illisible : on le montre quand même.
		return { filePath, title: documentTitle(filePath), type: "chapter" };
	}
}

/** Nœuds d'une liste de structuration, avec leurs enfants. */
function readEntries(
	book: string,
	entries: ManuscriptEntry[],
): Promise<ManuscriptNode[]> {
	return Promise.all(
		entries.map(async ({ file, children }) => {
			const node = await readNode(bookPath(book, file));
			if (children.length === 0) return node;
			return { ...node, children: await readEntries(book, children) };
		}),
	);
}

async function readBook(name: string): Promise<Book> {
	try {
		const { title, structuration } = parseManuscriptConfig(
			await window.api.projectFs.readFile(bookPath(name, MANUSCRIPT_FILE)),
		);
		return {
			name,
			// Titre de repli : le nom du dossier, si manuscript.yaml n'en donne pas.
			title: title || name,
			nodes: await readEntries(name, structuration),
		};
	} catch {
		// Tome listé mais absent ou illisible : on le montre quand même.
		return { name, title: name, nodes: [] };
	}
}

/**
 * Tomes du projet dans l'ordre du fichier .passage, avec leur titre et leurs
 * nœuds. Relus à chaque nouvel arbre : le main en renvoie un à chaque
 * changement sur le disque, contenu des fichiers compris.
 */
export function useBooks(): Book[] {
	const tree = useProjectTreeStore((state) => state.tree);
	const names = useProject()?.books;
	// useProject renvoie une nouvelle liste à chaque relecture : on compare le
	// contenu pour ne pas relire les tomes deux fois par arbre.
	const namesKey = names?.join("/") ?? null;

	const load = useCallback(() => {
		if (!tree) return [];
		// Fichier .passage illisible, peut-être en cours d'édition : on garde les tomes.
		if (namesKey === null) return undefined;
		const names = namesKey === "" ? [] : namesKey.split("/");
		return Promise.all(names.map(readBook));
	}, [tree, namesKey]);

	return useAsyncValue<Book[]>(load, []);
}

/**
 * Tome choisi dans useActiveBookStore, ou le premier s'il n'y en a pas ou s'il
 * a disparu du projet. null si le projet n'a aucun tome.
 */
export function useActiveBook(books: Book[]): Book | null {
	const activeBook = useActiveBookStore((state) => state.activeBook);
	return books.find((book) => book.name === activeBook) ?? books[0] ?? null;
}
