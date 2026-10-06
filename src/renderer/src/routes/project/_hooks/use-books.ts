import { useEffect, useState } from "react";

import { parseMarkdown } from "@shared/markdown";
import { bookPath, MANUSCRIPT_FILE } from "@shared/project";
import { parse } from "yaml";

import { readString, useProject } from "@/routes/project/_hooks/use-project";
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
	// Titre de repli : le nom du fichier, si le front matter n'en donne pas.
	const fallbackTitle = filePath.replace(/^.*\//, "").replace(/\.md$/, "");
	try {
		const { meta } = parseMarkdown(
			await window.api.projectFs.readFile(filePath),
		);
		const title = meta.get("title");
		const type = meta.get("type");
		return {
			filePath,
			title: typeof title === "string" && title !== "" ? title : fallbackTitle,
			type: NODE_TYPES.find((nodeType) => nodeType === type) ?? "chapter",
		};
	} catch {
		// Fichier listé mais absent ou illisible : on le montre quand même.
		return { filePath, title: fallbackTitle, type: "chapter" };
	}
}

/**
 * Nœuds d'une liste de structuration. Chaque élément est un fichier
 * (« chapter1.md ») ou un fichier et ses enfants (« chapter1.md: [...] »),
 * relatif au dossier du tome. Les éléments mal formés sont ignorés.
 */
async function readEntries(
	book: string,
	list: unknown,
): Promise<ManuscriptNode[]> {
	if (!Array.isArray(list)) return [];
	const nodes = await Promise.all(
		list.map(async (entry: unknown) => {
			if (typeof entry === "string") return readNode(bookPath(book, entry));
			if (!entry || typeof entry !== "object" || Array.isArray(entry)) {
				return null;
			}
			const [file, children] = Object.entries(entry)[0] ?? [];
			if (typeof file !== "string") return null;
			const node = await readNode(bookPath(book, file));
			const childNodes = await readEntries(book, children);
			return childNodes.length > 0 ? { ...node, children: childNodes } : node;
		}),
	);
	return nodes.filter((node): node is ManuscriptNode => node !== null);
}

async function readBook(name: string): Promise<Book> {
	try {
		// Le fichier peut être édité à la main : on vérifie la forme.
		const config: unknown = parse(
			await window.api.projectFs.readFile(bookPath(name, MANUSCRIPT_FILE)),
		);
		const structuration =
			config && typeof config === "object" && "structuration" in config
				? config.structuration
				: null;
		return {
			name,
			// Titre de repli : le nom du dossier, si manuscript.yaml n'en donne pas.
			title: readString(config, "title") || name,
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
	const [books, setBooks] = useState<Book[]>([]);

	useEffect(() => {
		if (!tree || namesKey === null) return;
		// Une lecture lente ne doit pas écraser le résultat d'une plus récente.
		let cancelled = false;

		const names = namesKey === "" ? [] : namesKey.split("/");
		Promise.all(names.map(readBook)).then((books) => {
			if (!cancelled) setBooks(books);
		});

		return () => {
			cancelled = true;
		};
	}, [tree, namesKey]);

	return books;
}

/**
 * Tome choisi dans useActiveBookStore, ou le premier s'il n'y en a pas ou s'il
 * a disparu du projet. null si le projet n'a aucun tome.
 */
export function useActiveBook(books: Book[]): Book | null {
	const activeBook = useActiveBookStore((state) => state.activeBook);
	return books.find((book) => book.name === activeBook) ?? books[0] ?? null;
}
