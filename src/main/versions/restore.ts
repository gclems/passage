import { readFile, stat } from "node:fs/promises";
import { join } from "node:path";

import { documentKey } from "@shared/manuscript";
import {
	BOOKS_DIRECTORY,
	bookPath,
	isProjectFile,
	PROJECT_FORMAT,
} from "@shared/project";
import { parseProjectConfig, parseProjectFormat } from "@shared/project-config";

import type { RestoreVersionResult } from "../../preload/versions";
import type { GitService, StoredFile } from "./git-service";
import {
	assertSafePath,
	blobId,
	readDiskId,
	removeFile,
	replaceFile,
} from "./project-files";
import { describeExcluded } from "./version-content";
import { toVersionErrorCode, VersionFailure } from "./version-error";

export type RestoreOptions = {
	/** Racine du projet. */
	root: string;
	/** Nom du fichier d'entrée ouvert, à la racine. */
	projectFile: string;
	version: string;
	/** Document à restaurer, null pour le projet entier. */
	path: string | null;
	author: string | null;
	/** Titres des versions créées avant et après. */
	titles: { backup: string; restored: string };
};

const isStructure = (path: string) => !path.endsWith(".md");

/** Contenu voulu de chaque fichier à restaurer, par chemin. */
async function findTargets(
	{ root, projectFile, path }: RestoreOptions,
	files: StoredFile[],
): Promise<Map<string, string>> {
	if (path !== null) {
		const file = files.find((file) => file.path === path);
		if (!file || isStructure(path)) {
			throw new VersionFailure("versionNotFound", path);
		}
		await assertBookExists(root, projectFile, path);
		return new Map([[path, file.blob]]);
	}

	// Un seul fichier d'entrée compte : celui qui est ouvert, même s'il portait
	// un autre nom. Il ne peut pas disparaître de sous la fenêtre.
	const entries = files.filter(
		({ path }) => isProjectFile(path) && !path.includes("/"),
	);
	const entry =
		entries.find(({ path }) => path === projectFile) ??
		(entries.length === 1 ? entries[0] : undefined);
	if (!entry) throw new VersionFailure("notAProject");
	return new Map([
		...files
			.filter((file) => !entries.includes(file))
			.map(({ path, blob }): [string, string] => [path, blob]),
		[projectFile, entry.blob],
	]);
}

/**
 * Un document d'un tome disparu reviendrait seul, sans la structure du tome. Si
 * son dossier est là, le tome est affiché, même absent de l'ordre.
 */
async function assertBookExists(
	root: string,
	projectFile: string,
	path: string,
): Promise<void> {
	const [directory, book] = path.split("/");
	if (directory !== BOOKS_DIRECTORY) return;
	try {
		// Fichier d'entrée illisible : aucun tome n'est affiché.
		parseProjectConfig(await readFile(join(root, projectFile), "utf8"));
		const folder = await stat(join(root, bookPath(book)));
		if (!folder.isDirectory()) throw new Error(`Pas un dossier : ${book}`);
	} catch {
		throw new VersionFailure("bookMissing", book);
	}
}

/**
 * Remet un document, ou tout le projet, dans l'état d'une version. L'état
 * actuel est d'abord gardé dans une version, et chaque fichier est comparé à
 * celle-ci juste avant d'être remplacé : rien ne se perd, même si la
 * restauration s'arrête au milieu.
 */
export async function restoreVersion(
	service: GitService,
	options: RestoreOptions,
): Promise<RestoreVersionResult> {
	const { root, projectFile, version, path, author, titles } = options;
	const deleted: string[] = [];
	let isStarted = false;
	let excluded: string[] = [];
	let include: string[] = [];
	try {
		const targets = await findTargets(
			options,
			await service.listFiles(root, version),
		);
		for (const target of targets.keys()) assertSafePath(target);

		const contents = await service.readBlobs(root, [...targets.values()]);
		for (const [blob, content] of contents) {
			if (blobId(content) !== blob) throw new VersionFailure("damaged", blob);
		}
		const entry = contents.get(targets.get(projectFile) ?? "");
		const format = entry && parseProjectFormat(entry.toString("utf8"));
		if (format && format > PROJECT_FORMAT) {
			throw new VersionFailure("newerFormat", `format ${format}`);
		}
		// Un lien au milieu d'un chemin : refusé avant d'avoir commencé.
		for (const target of targets.keys()) await readDiskId(root, target);

		const changed = (files: ReadonlyMap<string, string>) =>
			[...targets].filter(([path, blob]) => files.get(path) !== blob);
		const added = (files: ReadonlyMap<string, string>) =>
			path !== null
				? []
				: [...files.keys()].filter(
						(path) =>
							!targets.has(path) &&
							!(isProjectFile(path) && !path.includes("/")),
					);
		include = [...targets.keys()];
		const { files: current, excluded: left } = await service.createSnapshot(
			root,
			{
				title: titles.backup,
				author,
				include,
				shouldCreate: (files) =>
					changed(files).length > 0 || added(files).length > 0,
			},
		);
		excluded = left;
		const writes = changed(current);
		const removals = added(current);
		if (writes.length === 0 && removals.length === 0) {
			return {
				status: "unchanged",
				excluded: await describeExcluded(root, excluded),
			};
		}

		const remove = async (path: string): Promise<void> => {
			await removeFile(root, path, current.get(path));
			isStarted = true;
			deleted.push(path);
		};
		// Même fichier qu'un autre à écrire, sur un disque qui ignore la casse ou
		// la forme des accents : retiré avant, sinon il emporterait le nouveau.
		const keys = new Set([...targets.keys()].map(documentKey));
		const first = removals.filter((path) => keys.has(documentKey(path)));
		for (const path of first) await remove(path);
		// Les textes, puis la structure, puis ce qui est en trop : interrompue, la
		// restauration laisse tout visible, au pire dans les non classés.
		writes.sort(([a], [b]) => Number(isStructure(a)) - Number(isStructure(b)));
		for (const [path, blob] of writes) {
			const content = contents.get(blob);
			if (!content) throw new VersionFailure("damaged", blob);
			await replaceFile(root, path, content, current.get(path));
			isStarted = true;
		}
		for (const path of removals) {
			if (!first.includes(path)) await remove(path);
		}
	} catch (error) {
		console.error(error);
		return {
			status: "error",
			code: toVersionErrorCode(error),
			partial: isStarted,
			deleted,
		};
	}

	// Un échec ici ne change rien au projet restauré. include : ce qui vient d'une
	// version reste dans la suivante, même exclu depuis.
	const recorded = await service
		.createSnapshot(root, { title: titles.restored, author, include })
		.then(
			(snapshot) => {
				excluded = snapshot.excluded;
				return true;
			},
			(error) => {
				console.error(error);
				return false;
			},
		);
	return {
		status: "done",
		deleted,
		recorded,
		excluded: await describeExcluded(root, excluded),
	};
}
