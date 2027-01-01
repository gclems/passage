import { realpath } from "node:fs/promises";
import { basename } from "node:path";

import { parseProjectConfig } from "@shared/project-config";
import { projectFsErrorCode } from "@shared/project-fs-error";
import { ipcMain, type WebContents } from "electron";

import type {
	RestoreVersionRequest,
	VersionError,
	VersionErrorCode,
} from "../../preload/versions";
import { getLocale, i18n } from "../locale";
import { projectLocation, projectReader } from "../project-fs";
import { isVersionId } from "./git-repository";
import { gitService } from "./git-service";
import { restoreVersion } from "./restore";
import {
	describeVersions,
	readVersionSections,
	readVersionText,
} from "./version-content";
import { toVersionErrorCode, VersionFailure } from "./version-error";

const PAGE_SIZE = 20;

// Une opération à la fois par projet : deux fenêtres peuvent ouvrir le même
// dossier, par deux fichiers d'entrée.
const queues = new Map<string, Promise<unknown>>();

async function runExclusive<T>(
	root: string,
	task: () => Promise<T>,
): Promise<T> {
	const key = await realpath(root);
	const result = (queues.get(key) ?? Promise.resolve()).then(task);
	const settled = result.catch(() => undefined);
	queues.set(key, settled);
	settled.then(() => {
		if (queues.get(key) === settled) queues.delete(key);
	});
	return result;
}

/** ipcMain.handle sur le projet de la fenêtre, dont un échec est un résultat. */
function handle<Args extends unknown[], T>(
	channel: string,
	listener: (root: string, sender: WebContents, ...args: Args) => Promise<T>,
): void {
	ipcMain.handle(channel, async (event, ...args): Promise<T | VersionError> => {
		try {
			const { root } = projectLocation(event.sender);
			return await runExclusive(root, () =>
				listener(root, event.sender, ...(args as Args)),
			);
		} catch (error) {
			console.error(error);
			const code: VersionErrorCode =
				projectFsErrorCode(error) === "noProject"
					? "noProject"
					: toVersionErrorCode(error);
			return { status: "error", code };
		}
	});
}

/** Premier auteur du projet, null s'il n'en donne pas ou est illisible. */
async function readAuthor(sender: WebContents): Promise<string | null> {
	try {
		const config = await projectReader(sender).readConfig();
		return parseProjectConfig(config).authors[0] ?? null;
	} catch {
		return null;
	}
}

function toVersionId(value: unknown): string {
	if (!isVersionId(value)) throw new VersionFailure("versionNotFound");
	return value;
}

export function setupVersions(): void {
	handle("versions:list", async (root, _sender, after: unknown) => {
		const { versions, hasMore } = await gitService.listVersions(
			root,
			after === null ? null : toVersionId(after),
			PAGE_SIZE,
		);
		return {
			status: "done" as const,
			versions: await describeVersions(gitService, root, versions),
			hasMore,
		};
	});
	handle("versions:create", async (root, sender, title: unknown) => {
		const { id } = await gitService.createSnapshot(root, {
			title: String(title),
			author: await readAuthor(sender),
		});
		return { status: id === null ? ("unchanged" as const) : ("done" as const) };
	});
	handle("versions:read", async (root, _sender, version: unknown) => ({
		status: "done" as const,
		sections: await readVersionSections(gitService, root, toVersionId(version)),
	}));
	handle(
		"versions:readText",
		async (root, _sender, version: unknown, path: unknown) => ({
			status: "done" as const,
			body: await readVersionText(
				gitService,
				root,
				toVersionId(version),
				String(path),
			),
		}),
	);
	handle(
		"versions:restore",
		async (root, sender, request: RestoreVersionRequest) => {
			const version = toVersionId(request.version);
			const path = request.path === null ? null : String(request.path);
			const { title, date } = await gitService.readVersion(root, version);
			const values = {
				title,
				date: new Date(date).toLocaleString(getLocale(), {
					dateStyle: "medium",
					timeStyle: "short",
				}),
			};
			return restoreVersion(gitService, {
				root,
				projectFile: basename(projectLocation(sender).file),
				version,
				path,
				author: await readAuthor(sender),
				titles: {
					backup: i18n.t("project.versions.backupTitle", values),
					restored: i18n.t("project.versions.restoredTitle", values),
				},
			});
		},
	);
}
