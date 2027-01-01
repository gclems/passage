import { documentTitle, markdownToDoc } from "@shared/markdown";
import { bookPath, MANUSCRIPT_FILE } from "@shared/project";
import {
	createFinder,
	foldText,
	type SearchQuery,
	type TextRange,
} from "@shared/text-search";
import { getSchema } from "@tiptap/core";
import type { Node, Schema } from "@tiptap/pm/model";

import { editorExtensions } from "@/routes/project/-components/editor/extensions";
import {
	findInNode,
	type TextMatch,
} from "@/routes/project/-components/editor/find-in-node";
import { createLatestRun } from "@/routes/project/-hooks/latest-run";
import type { Book, ManuscriptNode } from "@/routes/project/-hooks/use-books";
import type { NoteCategory } from "@/routes/project/-hooks/use-notes";
import type { SearchScope } from "@/stores/search";

export type SearchedDocument = {
	filePath: string;
	title: string;
	/** Titres de ce qui contient le document : tome, chapitre… */
	location: string[];
	/** Tome du document, null pour une note. */
	book: string | null;
	/** Texte du fichier. null s'il est absent ou illisible. */
	body: string | null;
};

/** Noms des parties du projet qui n'ont pas de titre. */
type SectionLabels = { unclassified: string; trash: string; notes: string };

type ProjectDocuments = {
	documents: SearchedDocument[];
	trash: SearchedDocument[];
};

/**
 * Documents du projet dans l'ordre des résultats : chaque tome, suivi de ses
 * non classés, puis les notes et enfin la corbeille.
 */
export function listDocuments(
	books: Book[],
	categories: NoteCategory[],
	labels: SectionLabels,
): ProjectDocuments {
	const fromNodes = (
		book: string,
		nodes: ManuscriptNode[],
		location: string[],
	): SearchedDocument[] =>
		nodes.flatMap(({ filePath, title, body, children }) => [
			{ filePath, title, body, book, location },
			...fromNodes(book, children, [...location, title]),
		]);

	return {
		documents: [
			...books.flatMap(({ name, title, nodes, unclassified, invalid }) => [
				// Ses documents ne sont pas connus : signalé comme un fichier illisible.
				...(invalid
					? [
							{
								filePath: bookPath(name, MANUSCRIPT_FILE),
								title,
								body: null,
								book: name,
								location: [],
							},
						]
					: []),
				...fromNodes(name, nodes, [title]),
				...unclassified.map(({ filePath, title: documentTitle, body }) => ({
					filePath,
					title: documentTitle,
					body,
					book: name,
					location: [title, labels.unclassified],
				})),
			]),
			...categories.flatMap(({ title, notes }) =>
				notes.map((note) => ({
					...note,
					book: null,
					location: [labels.notes, title],
				})),
			),
		],
		trash: books.flatMap(({ name, title, trash }) =>
			fromNodes(name, trash, [title, labels.trash]),
		),
	};
}

/** Ce que l'auteur cherche, et où. */
export type SearchRequest = {
	query: SearchQuery;
	scope: SearchScope;
	includeTrash: boolean;
	/** Document affiché, null s'il n'y en a pas ou si on cherche partout. */
	path: string | null;
};

/** Documents où chercher, dans l'ordre des résultats. */
export function selectDocuments(
	{ documents, trash }: ProjectDocuments,
	{ scope, includeTrash, path }: SearchRequest,
): SearchedDocument[] {
	if (scope === "project") {
		return includeTrash ? [...documents, ...trash] : documents;
	}
	if (path === null) return [];
	const document = [...documents, ...trash].find(
		({ filePath }) => filePath === path,
	);
	// Absent des listes, comme dans un tome dont la structure est illisible :
	// son texte est alors celui de l'éditeur.
	return [
		document ?? {
			filePath: path,
			title: documentTitle(path),
			location: [],
			book: null,
			body: null,
		},
	];
}

export type DocumentResult = {
	document: SearchedDocument;
	titleRanges: TextRange[];
	matches: TextMatch[];
};

export type SearchResults = {
	request: SearchRequest;
	/** Documents où l'on a cherché, dans l'ordre. */
	documents: SearchedDocument[];
	/** Documents qui ont au moins un résultat. */
	found: DocumentResult[];
	/** Documents dont le texte n'a pas pu être cherché. */
	unreadable: SearchedDocument[];
};

/**
 * État de résultats par rapport à la demande actuelle : « current », « typing »
 * si seule la saisie ou sa comparaison a changé, « outdated » s'ils portent sur
 * d'autres documents.
 */
export function resultsState(
	{ request }: SearchResults,
	{ query, scope, includeTrash, path }: SearchRequest,
): "current" | "typing" | "outdated" {
	if (
		request.scope !== scope ||
		request.includeTrash !== includeTrash ||
		request.path !== path
	) {
		return "outdated";
	}
	return request.query === query ? "current" : "typing";
}

type Found = { query: SearchQuery; matches: TextMatch[] };

/**
 * Crée une fonction qui cherche dans des documents, sans relire ni rechercher
 * ce qui n'a pas changé depuis son dernier appel. openDocs : contenu de ceux
 * ouverts dans l'éditeur, qui remplace celui du disque. Un nouvel appel arrête
 * le précédent, dont le résultat est alors incomplet et à ignorer.
 */
export function createSearcher(): (
	project: ProjectDocuments,
	openDocs: Record<string, { doc: Node }>,
	request: SearchRequest,
) => Promise<SearchResults> {
	const startRun = createLatestRun();
	const parsed = new Map<string, { body: string; doc: Node }>();
	const known = new WeakMap<Node, Found>();
	let schema: Schema | undefined;

	function readDoc(filePath: string, body: string): Node {
		const file = parsed.get(filePath);
		if (file?.body === body) return file.doc;
		// Comme dans l'éditeur : les positions y sont les mêmes.
		schema ??= getSchema(editorExtensions({ placeholder: "" }));
		const doc = schema.nodeFromJSON(markdownToDoc(body));
		// Gardé aussi si cette recherche est arrêtée avant la fin.
		parsed.set(filePath, { body, doc });
		return doc;
	}

	return async (project, openDocs, request) => {
		const isOutdated = startRun();
		const { query } = request;
		const documents = selectDocuments(project, request);
		const results: SearchResults = {
			request,
			documents,
			found: [],
			unreadable: [],
		};
		const find = createFinder(query);
		for (const document of documents) {
			if (await isOutdated()) return results;
			const { filePath, title, body } = document;
			let doc = openDocs[filePath]?.doc;
			if (!doc) {
				if (body === null) {
					results.unreadable.push(document);
					continue;
				}
				try {
					doc = readDoc(filePath, body);
				} catch (error) {
					console.error(error);
					results.unreadable.push(document);
					continue;
				}
			}
			// Saisie vide : les fichiers sont lus d'avance.
			if (!find) continue;
			let found = known.get(doc);
			if (found?.query !== query) {
				found = { query, matches: findInNode(doc, query) };
				known.set(doc, found);
			}
			const titleRanges = find(
				foldText(title, { exact: query.exact, syntax: false }),
			);
			if (titleRanges.length > 0 || found.matches.length > 0) {
				results.found.push({ document, titleRanges, matches: found.matches });
			}
		}
		// Oublie les fichiers disparus du projet. Ceux hors de la portée actuelle
		// sont gardés, pour quand elle changera.
		const existing = new Set(
			[...project.documents, ...project.trash].map(({ filePath }) => filePath),
		);
		for (const filePath of parsed.keys()) {
			if (!existing.has(filePath)) parsed.delete(filePath);
		}
		return results;
	};
}

/**
 * Résultat suivant (step 1) ou précédent (-1) dans les textes, à partir de la
 * sélection de l'éditeur. Après le dernier, on revient au premier.
 */
export function adjacentMatch(
	found: DocumentResult[],
	documents: SearchedDocument[],
	current: { path: string | null; from: number; to: number },
	step: 1 | -1,
): { document: SearchedDocument; match: TextMatch } | null {
	const withMatches = found.filter(({ matches }) => matches.length > 0);
	const edge = (result: DocumentResult | undefined) =>
		result && {
			document: result.document,
			match: result.matches[step === 1 ? 0 : result.matches.length - 1],
		};

	const active = withMatches.find(
		({ document }) => document.filePath === current.path,
	);
	const inside =
		step === 1
			? active?.matches.find(({ from }) => from >= current.to)
			: active?.matches.findLast(({ to }) => to <= current.from);
	if (active && inside) return { document: active.document, match: inside };

	const positions = new Map(
		documents.map(({ filePath }, index) => [filePath, index]),
	);
	const position = (path: string | null) =>
		(path === null ? undefined : positions.get(path)) ?? -1;
	const start = position(current.path);
	const next =
		step === 1
			? (withMatches.find(
					({ document }) => position(document.filePath) > start,
				) ?? withMatches[0])
			: (withMatches.findLast(
					({ document }) => position(document.filePath) < start,
				) ?? withMatches.at(-1));
	return edge(next) ?? null;
}
