import { readFile, stat, writeFile } from "node:fs/promises";
import { basename, dirname, join } from "node:path";

import { app, ipcMain } from "electron";
import { parse } from "yaml";

import type { RecentProject } from "../preload/recent-projects";

// L'historique natif (app.addRecentDocument) est en écriture seule et absent
// sous Linux : on tient le nôtre, et on continue d'alimenter celui de l'OS.
const MAX_RECENT_PROJECTS = 12;

type StoredRecentProject = Omit<RecentProject, "exists">;

function recentProjectsFile(): string {
	return join(app.getPath("userData"), "recent-projects.json");
}

async function readRecentProjects(): Promise<StoredRecentProject[]> {
	try {
		const list: unknown = JSON.parse(
			await readFile(recentProjectsFile(), "utf8"),
		);
		// Le fichier peut être corrompu ou d'une ancienne forme : on vérifie.
		return Array.isArray(list)
			? list.filter(
					(entry): entry is StoredRecentProject =>
						typeof entry?.path === "string" &&
						typeof entry.title === "string" &&
						typeof entry.openedAt === "string",
				)
			: [];
	} catch {
		return [];
	}
}

// Écritures en file : deux ouvertures rapprochées ne doivent pas s'écraser.
let queue: Promise<unknown> = Promise.resolve();

function update(
	change: (list: StoredRecentProject[]) => StoredRecentProject[],
): Promise<void> {
	const next = queue.then(async () => {
		const list = change(await readRecentProjects());
		await writeFile(recentProjectsFile(), JSON.stringify(list, null, "\t"));
	});
	queue = next.catch((error) => console.error(error));
	return next;
}

async function readTitle(projectFile: string): Promise<string> {
	try {
		const config: unknown = parse(await readFile(projectFile, "utf8"));
		if (
			config &&
			typeof config === "object" &&
			"title" in config &&
			typeof config.title === "string" &&
			config.title !== ""
		) {
			return config.title;
		}
	} catch {
		// Titre de repli ci-dessous.
	}
	return basename(dirname(projectFile));
}

/** Place un projet en tête de l'historique (et de celui de l'OS). */
export async function addRecentProject(projectFile: string): Promise<void> {
	app.addRecentDocument(projectFile);
	const title = await readTitle(projectFile);
	await update((list) =>
		[
			{ path: projectFile, title, openedAt: new Date().toISOString() },
			...list.filter((entry) => entry.path !== projectFile),
		].slice(0, MAX_RECENT_PROJECTS),
	);
}

/** Historique du plus récent au plus ancien ; les projets déplacés ou supprimés y restent, marqués. */
async function listRecentProjects(): Promise<RecentProject[]> {
	await queue;
	return Promise.all(
		(await readRecentProjects()).map(async (entry) => ({
			...entry,
			exists: await stat(entry.path).then(
				(stats) => stats.isFile(),
				() => false,
			),
		})),
	);
}

export function setupRecentProjectsIpc(): void {
	ipcMain.handle("recentProjects:list", () => listRecentProjects());
	ipcMain.handle("recentProjects:remove", (_event, path: unknown) => {
		if (typeof path !== "string") throw new Error("Chemin invalide.");
		return update((list) => list.filter((entry) => entry.path !== path));
	});
}
