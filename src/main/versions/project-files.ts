import { createHash } from "node:crypto";
import { lstat, readdir, readFile, rm, rmdir } from "node:fs/promises";
import { dirname, join } from "node:path";

import {
	BOOKS_DIRECTORY,
	isProjectFile,
	NOTES_DIRECTORY,
} from "@shared/project";

import { entryType } from "../entry-type";
import { TEMP_SUFFIX, writeAtomic } from "../write-atomic";
import { VersionFailure, withRetry } from "./version-error";

// Ce qui appartient au projet, et que les versions gardent : le fichier
// d'entrée, books/, notes/ et les réglages Git de la racine. Un autre fichier
// posé dans le dossier n'est ni gardé, ni touché.
const DIRECTORIES = [BOOKS_DIRECTORY, NOTES_DIRECTORY];
const ROOT_FILES = [".gitignore", ".gitattributes"];

// État local, écritures en cours, et fichiers laissés par l'OS ou Word.
const EXCLUDED_NAME = new RegExp(
	[
		"^\\.git$",
		"^\\.passage$",
		`${TEMP_SUFFIX.replaceAll(".", "\\.")}$`,
		"^\\.DS_Store$",
		"^\\._",
		"^Thumbs\\.db$",
		"^desktop\\.ini$",
		"^~\\$",
		"^~.*\\.tmp$",
		"^\\.~lock\\.",
		// Verrou d'Emacs, qui est un lien.
		"^\\.#",
	].join("|"),
	"i",
);

/** Filtre Git équivalent à isProjectPath, aux fichiers exclus près. */
export const PROJECT_PATHSPEC = [
	":(top,glob)*.passage",
	...[...ROOT_FILES, ...DIRECTORIES].map((name) => `:(top,literal)${name}`),
];

/** true si ce chemin, relatif à la racine, est à garder dans les versions. */
export function isProjectPath(path: string): boolean {
	const names = path.split("/");
	if (names.some((name) => EXCLUDED_NAME.test(name))) return false;
	return names.length === 1
		? ROOT_FILES.includes(path) || isProjectFile(path)
		: DIRECTORIES.includes(names[0]);
}

/**
 * Fichiers du projet sur le disque. Un lien n'est pas suivi : à la place d'un
 * dossier ou d'un texte du projet, il est refusé, car ses textes passeraient
 * pour supprimés.
 */
export async function listProjectFiles(root: string): Promise<string[]> {
	const files: string[] = [];
	const visit = async (dir: string): Promise<void> => {
		const entries = await readdir(join(root, dir), { withFileTypes: true });
		for (const entry of entries) {
			const path = dir === "" ? entry.name : `${dir}/${entry.name}`;
			if (!DIRECTORIES.includes(path) && !isProjectPath(path)) continue;
			const type = await entryType(join(root, path), entry);
			if (type.isSymbolicLink()) {
				throw new VersionFailure("linkedFolder", path);
			}
			if (type.isDirectory()) {
				// À la racine, seuls books/ et notes/ sont au projet.
				if (dir !== "" || DIRECTORIES.includes(path)) await visit(path);
			} else if (type.isFile() && isProjectPath(path)) {
				files.push(path);
			}
		}
	};
	await visit("");
	return files;
}

// Noms que Windows réserve, avec ou sans extension.
const WINDOWS_RESERVED =
	/^(con|prn|aux|nul|com\d|lpt\d|conin\$|conout\$)(\.|$)/i;

/**
 * Vérifie un chemin lu dans une version, avant d'écrire : il ne doit ni sortir
 * du projet, ni y atteindre .git, sous aucune de ses formes.
 */
export function assertSafePath(
	path: string,
	isWindows = process.platform === "win32",
): void {
	const isSafe = path.split("/").every((name) => {
		if (name === "" || name === "." || name === "..") return false;
		if (/[\\\p{Cc}\uFFFD]/u.test(name)) return false;
		// macOS ignore certains caractères invisibles, Windows les points et
		// espaces finaux et les flux (« .git::$INDEX_ALLOCATION »). git~1 : nom court.
		const bare = name
			.replace(/\p{Cf}/gu, "")
			.replace(/:.*$/, "")
			.replace(/[. ]+$/, "");
		if (/^(\.git|git~\d+|\.passage)$/i.test(bare)) return false;
		if (!isWindows) return true;
		return !/[<>:"|?*]|[. ]$/.test(name) && !WINDOWS_RESERVED.test(name);
	});
	if (!isSafe || !isProjectPath(path)) {
		throw new VersionFailure("unsafePath", JSON.stringify(path));
	}
}

/** Empreinte que Git donne à un contenu. */
export function blobId(content: Uint8Array): string {
	return createHash("sha1")
		.update(`blob ${content.length}\0`)
		.update(content)
		.digest("hex");
}

/**
 * Empreinte du fichier présent à ce chemin, null s'il n'y en a pas. Refuse un
 * lien, à cet endroit ou au-dessus : on écrirait hors du projet.
 */
export async function readDiskId(
	root: string,
	path: string,
): Promise<string | null> {
	const names = path.split("/");
	for (let depth = 1; depth <= names.length; depth++) {
		const current = join(root, ...names.slice(0, depth));
		let stats: Awaited<ReturnType<typeof lstat>>;
		try {
			stats = await lstat(current);
		} catch (error) {
			if ((error as NodeJS.ErrnoException).code === "ENOENT") return null;
			throw error;
		}
		const isExpected =
			depth < names.length ? stats.isDirectory() : stats.isFile();
		if (!isExpected) throw new VersionFailure("unsafePath", path);
	}
	return blobId(await withRetry(() => readFile(join(root, ...names))));
}

/**
 * Le fichier doit encore être celui de la version de sauvegarde : sinon, le
 * remplacer ferait perdre du texte.
 */
async function assertUnchanged(
	root: string,
	path: string,
	expected: string | undefined,
): Promise<void> {
	if ((await readDiskId(root, path)) !== (expected ?? null)) {
		throw new VersionFailure("filesChanged", path);
	}
}

export async function replaceFile(
	root: string,
	path: string,
	content: Uint8Array,
	expected: string | undefined,
): Promise<void> {
	await assertUnchanged(root, path, expected);
	await withRetry(() => writeAtomic(join(root, ...path.split("/")), content));
}

/** Supprime un fichier, et les dossiers qu'il laisse vides. */
export async function removeFile(
	root: string,
	path: string,
	expected: string | undefined,
): Promise<void> {
	await assertUnchanged(root, path, expected);
	await withRetry(() => rm(join(root, ...path.split("/")), { force: true }));
	for (let dir = dirname(path); dir.includes("/"); dir = dirname(dir)) {
		try {
			await rmdir(join(root, ...dir.split("/")));
		} catch {
			// Pas vide, ou retenu par un autre programme : sans conséquence.
			return;
		}
	}
}
