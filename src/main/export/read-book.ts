import {
	documentFile,
	type Manuscript,
	type ManuscriptEntry,
	parseManuscript,
	readTitleComments,
} from "@shared/manuscript";
import {
	documentTitle,
	markdownToDoc,
	type PmNode,
	parseMarkdown,
} from "@shared/markdown";
import { bookPath, MANUSCRIPT_FILE } from "@shared/project";
import { type ProjectConfig, parseProjectConfig } from "@shared/project-config";

import type { MissingDocument } from "../../preload/exporter";
import { ExportError } from "./export-error";

export type ExportNode = {
	title: string;
	/** false pour une scène : son titre n'est pas exporté. */
	hasHeading: boolean;
	/** Texte du document (type doc). */
	body: PmNode;
	children: ExportNode[];
};

/** Un tome tel qu'il est exporté : ni corbeille, ni non classés. */
export type ExportBook = {
	title: string;
	authors: string[];
	/** Langue du texte (BCP 47), null si le projet n'en donne pas. */
	language: string | null;
	nodes: ExportNode[];
};

export type ProjectReader = {
	/** Contenu du fichier .passage. */
	readConfig: () => Promise<string>;
	/** Contenu d'un fichier, par chemin relatif à la racine du projet. */
	readFile: (path: string) => Promise<string>;
};

/**
 * Lit sur le disque le tome à exporter. missing : documents dont le fichier est
 * absent ou illisible. Ils ne sont pas dans le tome, où leurs enfants prennent
 * leur place.
 */
export async function readExportBook(
	{ readConfig, readFile }: ProjectReader,
	name: string,
): Promise<{ book: ExportBook; missing: MissingDocument[] }> {
	let config: ProjectConfig;
	let content = "";
	let manuscript: Manuscript;
	let comments: Map<string, string>;
	try {
		config = parseProjectConfig(await readConfig());
		if (!config.books.includes(name)) throw new Error(`Tome inconnu : ${name}`);
		content = await readFile(bookPath(name, MANUSCRIPT_FILE));
		manuscript = parseManuscript(content);
		comments = readTitleComments(content);
	} catch (error) {
		throw new ExportError("invalidProject", String(error), { cause: error });
	}
	if (manuscript.story.length === 0) throw new ExportError("emptyBook");

	const missing: MissingDocument[] = [];
	// L'un après l'autre : la liste des absents reste dans l'ordre du tome.
	const readEntries = async (
		entries: ManuscriptEntry[],
	): Promise<ExportNode[]> => {
		const nodes: ExportNode[] = [];
		for (const { id, children } of entries) {
			const path = bookPath(name, documentFile(id));
			let source: string;
			try {
				source = await readFile(path);
			} catch (error) {
				console.error(error);
				missing.push({ id, title: comments.get(id) ?? documentTitle(path) });
				nodes.push(...(await readEntries(children)));
				continue;
			}
			const { meta, body } = parseMarkdown(source);
			nodes.push({
				// Comme dans la barre latérale, y compris si l'en-tête est invalide.
				title:
					meta.errors.length > 0
						? (comments.get(id) ?? documentTitle(path))
						: documentTitle(path, meta).trim() || documentTitle(path),
				hasHeading: meta.get("type") !== "scene",
				body: markdownToDoc(body),
				children: await readEntries(children),
			});
		}
		return nodes;
	};
	const nodes = await readEntries(manuscript.story);

	return {
		book: {
			title: manuscript.title.trim() || name,
			authors: config.authors,
			language: config.language,
			nodes,
		},
		missing,
	};
}
