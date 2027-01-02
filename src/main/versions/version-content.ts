import { readFile } from "node:fs/promises";
import { join } from "node:path";

import { orderBooks } from "@shared/books";
import {
	documentFile,
	documentKey,
	type ManuscriptEntry,
	parseManuscript,
} from "@shared/manuscript";
import { documentTitle, parseMarkdown } from "@shared/markdown/front-matter";
import {
	BOOKS_DIRECTORY,
	bookPath,
	isProjectFile,
	MANUSCRIPT_FILE,
	NOTE_CATEGORY_FILE,
	NOTES_DIRECTORY,
} from "@shared/project";
import {
	parseConfigTitle,
	parseNoteCategoryTitle,
	parseProjectConfig,
} from "@shared/project-config";

import type {
	ExcludedDocument,
	Version,
	VersionChange,
	VersionDocument,
	VersionSection,
} from "../../preload/versions";
import type {
	FileChange,
	GitService,
	StoredFile,
	StoredVersion,
} from "./git-service";
import { VersionFailure } from "./version-error";

/** Éléments nommés par version dans la liste. */
const SHOWN_CHANGES = 5;

/** Au-delà, un fichier n'est pas lu pour son seul titre. */
const MAX_TITLED_SIZE = 5_000_000;

type Kind = VersionChange["kind"];

const KIND_ORDER: Kind[] = [
	"document",
	"structure",
	"category",
	"settings",
	"other",
];

function kindOf(path: string): Kind {
	const names = path.split("/");
	if (names.length === 1) return isProjectFile(path) ? "settings" : "other";
	if (path.endsWith(".md")) return "document";
	if (names.length !== 3) return "other";
	if (names[0] === BOOKS_DIRECTORY && names[2] === MANUSCRIPT_FILE) {
		return "structure";
	}
	if (names[0] === NOTES_DIRECTORY && names[2] === NOTE_CATEGORY_FILE) {
		return "category";
	}
	return "other";
}

/** Titre écrit dans un fichier. À défaut, son nom ou celui de son dossier. */
function titleOf(path: string, content: Buffer | undefined): string {
	const names = path.split("/");
	const text = content?.toString("utf8") ?? "";
	const kind = kindOf(path);
	if (kind === "document") return documentTitle(path, parseMarkdown(text).meta);
	const fallback =
		kind === "structure" || kind === "category"
			? names[1]
			: (names.at(-1) ?? path);
	if (kind === "other") return fallback;
	try {
		const title =
			kind === "category"
				? parseNoteCategoryTitle(text)
				: parseConfigTitle(text);
		return title || fallback;
	} catch {
		return fallback;
	}
}

function firstChanges(changes: FileChange[]): FileChange[] {
	const rank = ({ path }: FileChange) => KIND_ORDER.indexOf(kindOf(path));
	return [...changes].sort((a, b) => rank(a) - rank(b)).slice(0, SHOWN_CHANGES);
}

/** Nomme ce que chaque version a touché par son titre, pas par son fichier. */
export async function describeVersions(
	service: GitService,
	root: string,
	versions: StoredVersion[],
): Promise<Version[]> {
	const shown = versions.map(({ changes }) => firstChanges(changes));
	const contents = await service.readBlobs(
		root,
		shown.flat().map(({ blob }) => blob),
		MAX_TITLED_SIZE,
	);
	return versions.map(({ id, title, date, changes }, index) => ({
		id,
		title,
		date,
		total: changes.length,
		changes: shown[index].map(({ path, blob, deleted }) => ({
			kind: kindOf(path),
			title: titleOf(path, contents.get(blob)),
			deleted,
		})),
	}));
}

/**
 * Nomme les textes et la structure du projet que les versions ne gardent pas :
 * l'auteur doit le savoir. Les autres fichiers exclus sont sans importance.
 */
export async function describeExcluded(
	root: string,
	paths: string[],
): Promise<ExcludedDocument[]> {
	const documents = paths
		.filter((path) => /\.(md|yaml|passage)$/i.test(path))
		.sort(
			(a, b) =>
				KIND_ORDER.indexOf(kindOf(a)) - KIND_ORDER.indexOf(kindOf(b)) ||
				a.localeCompare(b),
		);
	return Promise.all(
		documents.map(async (path) => ({
			path,
			kind: kindOf(path),
			title: titleOf(
				path,
				await readFile(join(root, path)).catch(() => undefined),
			),
		})),
	);
}

/** Documents d'une version, rangés comme ils l'étaient. */
export async function readVersionSections(
	service: GitService,
	root: string,
	version: string,
): Promise<VersionSection[]> {
	const files = await service.listFiles(root, version);
	const contents = await service.readBlobs(
		root,
		files
			.filter(({ path }) => kindOf(path) !== "other")
			.map(({ blob }) => blob),
		MAX_TITLED_SIZE,
	);
	const byPath = new Map(files.map((file) => [file.path, file]));
	const read = (path: string): Buffer | undefined =>
		contents.get(byPath.get(path)?.blob ?? "");
	const toDocument = (path: string, depth = 0): VersionDocument => ({
		path,
		depth,
		title: titleOf(path, read(path)),
	});
	const documents = files.filter(({ path }) => kindOf(path) === "document");
	const inDirectory = (dir: string) =>
		documents.filter(({ path }) => path.startsWith(`${dir}/`));

	const sections: VersionSection[] = [];
	for (const book of orderedBooks(files, contents)) {
		const manuscriptPath = bookPath(book, MANUSCRIPT_FILE);
		const title = titleOf(manuscriptPath, read(manuscriptPath));
		const left = new Map(
			inDirectory(bookPath(book)).map(({ path }) => [documentKey(path), path]),
		);
		const take = (entries: ManuscriptEntry[], depth = 0): VersionDocument[] =>
			entries.flatMap(({ id, children }) => {
				const key = documentKey(bookPath(book, documentFile(id)));
				const path = left.get(key);
				left.delete(key);
				return [
					...(path === undefined ? [] : [toDocument(path, depth)]),
					...take(children, depth + 1),
				];
			});
		const { story, trash } = readStructure(read(manuscriptPath));
		sections.push({ kind: "book", title, documents: take(story) });
		const trashed = take(trash);
		const unclassified = [...left.values()].map((path) => toDocument(path));
		sections.push({ kind: "unclassified", title, documents: unclassified });
		sections.push({ kind: "trash", title, documents: trashed });
	}

	const categories = new Set(
		inDirectory(NOTES_DIRECTORY).map(({ path }) =>
			path.split("/").slice(0, -1).join("/"),
		),
	);
	for (const category of categories) {
		const config = `${category}/${NOTE_CATEGORY_FILE}`;
		sections.push({
			kind: "category",
			title: titleOf(config, read(config)),
			documents: documents
				.filter(({ path }) => path.replace(/\/[^/]*$/, "") === category)
				.map(({ path }) => toDocument(path)),
		});
	}
	return sections.filter(({ documents }) => documents.length > 0);
}

function readStructure(content: Buffer | undefined) {
	try {
		return parseManuscript(content?.toString("utf8") ?? "");
	} catch {
		// Illisible : ses documents sont montrés sans ordre.
		return { story: [], trash: [] };
	}
}

/** Tomes de la version, dans l'ordre du projet s'il est lisible. */
function orderedBooks(
	files: StoredFile[],
	contents: ReadonlyMap<string, Buffer>,
): string[] {
	const books = new Set<string>();
	for (const { path, blob } of files) {
		if (kindOf(path) !== "settings") continue;
		try {
			const config = contents.get(blob)?.toString("utf8") ?? "";
			for (const book of parseProjectConfig(config).books) books.add(book);
		} catch {
			// Fichier d'entrée illisible : ordre des dossiers.
		}
	}
	const existing = new Set(
		files
			.map(({ path }) => path.split("/"))
			.filter((names) => names[0] === BOOKS_DIRECTORY && names.length > 2)
			.map((names) => names[1]),
	);
	const folders = [...existing].map((name) => ({ name, hasFiles: true }));
	return orderBooks([...books], folders)
		.filter(({ missing }) => !missing)
		.map(({ name }) => name);
}

/** Fichier d'un document tel qu'il était dans une version, null s'il n'y était pas. */
export async function readVersionText(
	service: GitService,
	root: string,
	version: string,
	path: string,
): Promise<string | null> {
	if (kindOf(path) !== "document") {
		throw new VersionFailure("versionNotFound", path);
	}
	const files = await service.listFiles(root, version);
	const file = files.find((file) => file.path === path);
	if (!file) return null;
	const contents = await service.readBlobs(root, [file.blob]);
	return contents.get(file.blob)?.toString("utf8") ?? "";
}
