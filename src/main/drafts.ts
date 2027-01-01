import { mkdir, readdir, readFile, rm, writeFile } from "node:fs/promises";
import { join } from "node:path";

import { ProjectFsError } from "@shared/project-fs-error";

import type { DraftFile } from "../preload/project-fs";
import { writeAtomic } from "./write-atomic";

const LOCAL_DIR = ".passage";
const EXTENSION = ".json";

// Choisi par le renderer et utilisé comme nom de fichier : ni « / » ni « . ».
const DRAFT_ID = /^[\w-]{1,64}$/;

function draftsDir(root: string): string {
	return join(root, LOCAL_DIR, "recovery");
}

function draftFile(root: string, id: unknown): string {
	if (typeof id !== "string" || !DRAFT_ID.test(id)) {
		throw new ProjectFsError("invalidPath", "brouillon");
	}
	return join(draftsDir(root), `${id}${EXTENSION}`);
}

/** Brouillons du projet, tels quels : leur contenu n'est pas vérifié ici. */
export async function listDrafts(root: string): Promise<DraftFile[]> {
	let names: string[];
	try {
		names = await readdir(draftsDir(root));
	} catch (error) {
		if ((error as NodeJS.ErrnoException).code === "ENOENT") return [];
		throw error;
	}

	const drafts: DraftFile[] = [];
	for (const name of names) {
		const id = name.slice(0, -EXTENSION.length);
		if (!name.endsWith(EXTENSION) || !DRAFT_ID.test(id)) continue;
		try {
			const content = await readFile(draftFile(root, id), "utf8");
			drafts.push({ id, content });
		} catch (error) {
			// Un brouillon illisible ne doit pas cacher les autres.
			console.error(error);
		}
	}
	return drafts;
}

export async function writeDraft(
	root: string,
	id: unknown,
	content: string,
): Promise<void> {
	const file = draftFile(root, id);
	await mkdir(draftsDir(root), { recursive: true });
	// État local : jamais versionné, même si le projet n'a pas de .gitignore.
	await writeFile(join(root, LOCAL_DIR, ".gitignore"), "*\n", {
		flag: "wx",
	}).catch((error: NodeJS.ErrnoException) => {
		if (error.code !== "EEXIST") throw error;
	});
	await writeAtomic(file, content);
}

/** Suppression définitive, sans passer par la corbeille de l'OS. */
export async function removeDraft(root: string, id: unknown): Promise<void> {
	await rm(draftFile(root, id), { force: true });
}
