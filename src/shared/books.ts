import { BOOKS_DIRECTORY } from "./project";
import { parseProjectConfig } from "./project-config";
import {
	addToYamlList,
	assertYamlList,
	removeFromYamlList,
	sortYamlList,
} from "./yaml-text";

// Tomes d'un projet : ceux de la clé books du fichier .passage, dans l'ordre,
// puis ceux dont le dossier existe sans y être listé.

/** Dossier de books/. hasFiles : il contient un manuscript.yaml ou un texte. */
export type BookFolder = { name: string; hasFiles: boolean };

export type BookEntry = {
	/** Nom du dossier, tel qu'il est sur le disque s'il existe. */
	name: string;
	/** false : dossier absent de la clé books. */
	listed: boolean;
	/** true : tome listé dont le dossier n'existe pas. */
	missing: boolean;
};

/** Où mettre un tome : à côté d'un autre, ou un cran plus haut ou plus bas. */
export type BookTarget =
	| { place: "before" | "after"; name: string }
	| { place: "up" | "down" };

type TreeNode =
	| { kind: "file"; name: string }
	| { kind: "directory"; name: string; children: TreeNode[] };

const isHidden = ({ name }: TreeNode) => name.startsWith(".");

function hasFiles(nodes: TreeNode[]): boolean {
	return nodes.some(
		(node) =>
			!isHidden(node) &&
			(node.kind === "directory"
				? hasFiles(node.children)
				: /\.md$|^manuscript\.yaml$/.test(node.name)),
	);
}

/** Dossiers de books/, dans l'arborescence d'un projet. */
export function listBookFolders(tree: { children: TreeNode[] }): BookFolder[] {
	const books = tree.children.find(({ name }) => name === BOOKS_DIRECTORY);
	if (books?.kind !== "directory") return [];
	return books.children.flatMap((node) =>
		node.kind === "directory" && !isHidden(node)
			? [{ name: node.name, hasFiles: hasFiles(node.children) }]
			: [],
	);
}

const bookKey = (name: string) => name.normalize("NFC").toLowerCase();

/** Dossier que désigne un nom : Windows et macOS ignorent la casse. */
function findFolder(
	name: string,
	folders: readonly BookFolder[],
): string | undefined {
	return (
		folders.find((folder) => folder.name === name) ??
		folders.find((folder) => bookKey(folder.name) === bookKey(name))
	)?.name;
}

/** Tous les tomes du projet, chacun une seule fois, dans l'ordre affiché. */
export function orderBooks(
	listed: readonly string[],
	folders: readonly BookFolder[],
): BookEntry[] {
	const books = new Map<string, BookEntry>();
	for (const item of listed) {
		if (item === "") continue;
		const folder = findFolder(item, folders);
		const name = folder ?? item;
		if (books.has(name)) continue;
		books.set(name, { name, listed: true, missing: folder === undefined });
	}
	for (const { name, hasFiles } of folders) {
		if (!hasFiles || books.has(name)) continue;
		books.set(name, { name, listed: false, missing: false });
	}
	return [...books.values()];
}

// Ordre des clés du fichier .passage (SPEC §4).
const ORDER = ["format", "title", "language", "authors", "books"];

// Les fonctions suivantes changent la clé books d'un contenu de fichier
// .passage, dont le reste est gardé. Elles lèvent une erreur s'il est invalide,
// ou si books n'est pas une liste.

/** Ajoute un tome à la fin de l'ordre. */
export function addBook(content: string, name: string): string {
	assertYamlList(content, "books");
	return addToYamlList(content, "books", name, { order: ORDER });
}

/** Retire un tome de l'ordre. */
export function removeBook(
	content: string,
	folders: readonly BookFolder[],
	name: string,
): string {
	assertYamlList(content, "books");
	return parseProjectConfig(content)
		.books.filter((item) => (findFolder(item, folders) ?? item) === name)
		.reduce(
			(source, item) => removeFromYamlList(source, "books", item),
			content,
		);
}

/**
 * Déplace un tome. Ceux qui n'étaient pas listés le deviennent s'ils se
 * retrouvent avant un tome qui l'est : l'ordre écrit est celui qu'on voit.
 * Renvoie null si le tome, ou celui qui sert de repère, n'existe plus.
 */
export function moveBook(
	content: string,
	folders: readonly BookFolder[],
	name: string,
	target: BookTarget,
): string | null {
	assertYamlList(content, "books");
	const { books: listed } = parseProjectConfig(content);
	const books = orderBooks(listed, folders);
	const from = books.findIndex((book) => book.name === name);
	if (from === -1) return null;
	const [book] = books.splice(from, 1);

	let to: number;
	if ("name" in target) {
		if (target.name === name) return content;
		to = books.findIndex((other) => other.name === target.name);
		if (to === -1) return null;
		if (target.place === "after") to++;
	} else {
		to = target.place === "up" ? from - 1 : from + 1;
	}
	if (to === from || to < 0 || to > books.length) return content;
	books.splice(to, 0, { ...book, listed: true });

	const order = books.slice(0, books.findLastIndex(({ listed }) => listed) + 1);
	const isListed = new Set(
		listed.map((item) => findFolder(item, folders) ?? item),
	);
	const written = order
		.filter((book) => !isListed.has(book.name))
		.reduce((source, { name }) => addBook(source, name), content);
	const ranks = new Map(order.map((book, index) => [book.name, index]));
	return sortYamlList(
		written,
		"books",
		(item) => ranks.get(findFolder(item, folders) ?? item) ?? order.length,
	);
}
