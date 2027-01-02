import { useCallback } from "react";

import { type BookEntry, listBookFolders, orderBooks } from "@shared/books";
import {
	type DocumentType,
	readDocumentFields,
	toDocumentType,
} from "@shared/document-fields";
import {
	documentFile,
	documentKey,
	type ManuscriptEntry,
	parseManuscript,
	readTitleComments,
} from "@shared/manuscript";
import { documentTitle, parseMarkdown } from "@shared/markdown";
import { bookPath } from "@shared/project";
import type { ProjectConfig } from "@shared/project-config";
import { projectFsErrorCode } from "@shared/project-fs-error";

import { useAsyncValue } from "@/hooks/use-async-value";
import { readManuscriptFile } from "@/routes/project/-hooks/manuscript-files";
import { useActiveBookStore } from "@/stores/active-book";
import { useProjectTreeStore } from "@/stores/project-tree";

/** Types proposés à la création. */
export const NODE_TYPES = ["part", "chapter", "scene"] as const;

export type NodeType = (typeof NODE_TYPES)[number];

export type ManuscriptNode = {
	/** Identifiant du document dans manuscript.yaml. */
	id: string;
	filePath: string;
	title: string;
	type: DocumentType;
	labels: string[];
	/** true si le fichier du document n'existe pas. */
	missing: boolean;
	/** Texte du fichier, sans son en-tête. null s'il est absent ou illisible. */
	body: string | null;
	children: ManuscriptNode[];
};

/** Fichier .md du dossier d'un tome, absent de son manuscript.yaml. */
export type UnclassifiedDocument = {
	id: string;
	filePath: string;
	title: string;
	labels: string[];
	/** Texte du fichier, sans son en-tête. null s'il est illisible. */
	body: string | null;
};

export type Book = {
	/** Nom du dossier du tome dans books/. */
	name: string;
	title: string;
	nodes: ManuscriptNode[];
	trash: ManuscriptNode[];
	unclassified: UnclassifiedDocument[];
	/** false si son dossier existe sans être dans l'ordre des tomes. */
	listed: boolean;
	/** true si son dossier n'existe pas. Le tome est alors aussi invalid. */
	missing: boolean;
	/** true si manuscript.yaml ne peut pas être lu. */
	invalid: boolean;
};

type FsRoot = Awaited<ReturnType<Window["api"]["projectFs"]["readTree"]>>;

/** Tous les nœuds d'une arborescence, dans l'ordre de lecture. */
export function flattenNodes(nodes: ManuscriptNode[]): ManuscriptNode[] {
	return nodes.flatMap((node) => [node, ...flattenNodes(node.children)]);
}

/** Nombre de chapitres d'une arborescence, à toute profondeur. */
export function countChapters(nodes: ManuscriptNode[]): number {
	return flattenNodes(nodes).filter(({ type }) => type === "chapter").length;
}

/** Nœuds d'une liste de documents, avec leurs enfants. */
function readEntries(
	book: string,
	entries: ManuscriptEntry[],
	comments: ReadonlyMap<string, string>,
): Promise<ManuscriptNode[]> {
	return Promise.all(
		entries.map(async ({ id, children }): Promise<ManuscriptNode> => {
			const filePath = bookPath(book, documentFile(id));
			const node = {
				id,
				filePath,
				children: await readEntries(book, children, comments),
			};
			try {
				const { meta, body } = parseMarkdown(
					await window.api.projectFs.readFile(filePath),
				);
				return {
					...node,
					title:
						meta.errors.length > 0
							? (comments.get(id) ?? documentTitle(filePath))
							: documentTitle(filePath, meta),
					type: toDocumentType(meta.get("type")),
					labels: readDocumentFields(meta)?.labels ?? [],
					missing: false,
					body,
				};
			} catch (error) {
				// Fichier listé mais absent ou illisible : on le montre quand même.
				return {
					...node,
					title: comments.get(id) ?? documentTitle(filePath),
					type: "chapter",
					labels: [],
					missing: projectFsErrorCode(error) === "notFound",
					body: null,
				};
			}
		}),
	);
}

/** Identifiants des fichiers .md du dossier d'un tome, sous-dossiers compris. */
function listDocumentIds(tree: FsRoot, book: string): string[] {
	const dir = bookPath(book);
	const list = (nodes: FsRoot["children"]): string[] =>
		nodes.flatMap((node) => {
			// Fichiers cachés : jamais des documents (ex. « ._a.md » de macOS).
			if (node.name.startsWith(".")) return [];
			if (node.kind === "directory") {
				return node.path === dir ||
					dir.startsWith(`${node.path}/`) ||
					node.path.startsWith(`${dir}/`)
					? list(node.children)
					: [];
			}
			return node.path.startsWith(`${dir}/`) && node.path.endsWith(".md")
				? [node.path.slice(dir.length + 1, -".md".length)]
				: [];
		});
	return list(tree.children);
}

async function readUnclassified(
	book: string,
	tree: FsRoot,
	nodes: ManuscriptNode[],
): Promise<UnclassifiedDocument[]> {
	const files = listDocumentIds(tree, book);
	const listed = new Set<string>();
	const visit = ({ id, missing, children }: ManuscriptNode) => {
		listed.add(id);
		// Lu sous un nom un peu différent, sur un disque qui ignore la casse ou la
		// forme des accents : c'est ce fichier-là, il n'est pas à classer.
		if (!missing && !files.includes(id)) {
			const key = documentKey(id);
			for (const file of files) {
				if (documentKey(file) === key) listed.add(file);
			}
		}
		children.forEach(visit);
	};
	nodes.forEach(visit);

	return Promise.all(
		files
			.filter((id) => !listed.has(id))
			.map(async (id) => {
				const filePath = bookPath(book, documentFile(id));
				try {
					const { meta, body } = parseMarkdown(
						await window.api.projectFs.readFile(filePath),
					);
					return {
						id,
						filePath,
						title: documentTitle(filePath, meta),
						labels: readDocumentFields(meta)?.labels ?? [],
						body,
					};
				} catch {
					return {
						id,
						filePath,
						title: documentTitle(filePath),
						labels: [],
						body: null,
					};
				}
			}),
	);
}

async function readBook(
	{ name, listed, missing }: BookEntry,
	tree: FsRoot,
): Promise<Book> {
	try {
		if (missing) throw new Error(`Dossier introuvable : ${name}`);
		const content = await readManuscriptFile(name);
		const { title, story, trash } = parseManuscript(content);
		const comments = readTitleComments(content);
		const nodes = await readEntries(name, story, comments);
		const trashNodes = await readEntries(name, trash, comments);
		return {
			name,
			// Titre de repli : le nom du dossier, si manuscript.yaml n'en donne pas.
			title: title || name,
			listed,
			missing,
			nodes,
			trash: trashNodes,
			unclassified: await readUnclassified(name, tree, [
				...nodes,
				...trashNodes,
			]),
			invalid: false,
		};
	} catch {
		// Tome listé mais illisible : on le montre quand même. Ses documents ne
		// sont pas « non classés » pour autant.
		return {
			name,
			title: name,
			listed,
			missing,
			nodes: [],
			trash: [],
			unclassified: [],
			invalid: true,
		};
	}
}

/**
 * Tomes du projet dans l'ordre du fichier .passage, suivis de ceux qu'il ne
 * liste pas, avec leur titre et leurs nœuds. Relus à chaque nouvel arbre : le
 * main en renvoie un à chaque changement sur le disque, contenu des fichiers
 * compris.
 */
export function useBooks(project: ProjectConfig | null): Book[] {
	const tree = useProjectTreeStore((state) => state.tree);
	const names = project?.books;
	// useProject renvoie une nouvelle liste à chaque relecture : on compare le
	// contenu pour ne pas relire les tomes deux fois par arbre.
	const namesKey = names ? JSON.stringify(names) : null;

	const load = useCallback(() => {
		if (!tree) return [];
		// Fichier .passage illisible, peut-être en cours d'édition : on garde les tomes.
		if (namesKey === null) return undefined;
		const books = orderBooks(JSON.parse(namesKey), listBookFolders(tree));
		return Promise.all(books.map((book) => readBook(book, tree)));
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
