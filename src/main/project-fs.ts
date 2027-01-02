import { type FSWatcher, watch } from "node:fs";
import {
	mkdir,
	readdir,
	readFile,
	rename,
	stat,
	writeFile,
} from "node:fs/promises";
import {
	basename,
	dirname,
	isAbsolute,
	join,
	relative,
	resolve,
} from "node:path";

import { type BookTarget, listBookFolders } from "@shared/books";
import { isProjectFile, PROJECT_FORMAT } from "@shared/project";
import { parseProjectFormat, setProjectLanguage } from "@shared/project-config";
import {
	ProjectFsError,
	type ProjectFsErrorCode,
} from "@shared/project-fs-error";
import {
	type IpcMainInvokeEvent,
	ipcMain,
	shell,
	type WebContents,
} from "electron";

import type { DirectoryEntry, FsNode, FsRoot } from "../preload/project-fs";
import {
	type BookProject,
	createBook,
	deleteBook,
	moveBook,
	unlistBook,
} from "./books";
import { listDrafts, removeDraft, writeDraft } from "./drafts";
import { entryType } from "./entry-type";
import { listDirectory } from "./list-directory";
import { runExclusive } from "./project-queue";
import { addRecentProject } from "./recent-projects";
import { TEMP_SUFFIX, writeAtomic } from "./write-atomic";

// Délai de regroupement des événements du watcher : une écriture atomique ou
// un checkout Git en produisent des dizaines d'affilée.
const WATCH_DEBOUNCE_MS = 100;

// Jamais montrés au renderer : Git, état local de l'application, bruit de l'OS.
const IGNORED_NAMES = new Set([".git", ".passage", ".DS_Store", "Thumbs.db"]);

function isIgnored(name: string): boolean {
	return IGNORED_NAMES.has(name) || name.endsWith(TEMP_SUFFIX);
}

type OpenProject = {
	root: string;
	/** Fichier d'entrée (.passage). */
	file: string;
	watcher: FSWatcher;
	timer: NodeJS.Timeout | null;
};

// Projet ouvert par chaque renderer, indexé par l'id des webContents : le
// renderer ne manipule que des chemins relatifs, la racine reste ici.
const projects = new Map<number, OpenProject>();

// webContents dont on surveille déjà la destruction.
const trackedContents = new Set<number>();

async function readChildren(root: string, dir: string): Promise<FsNode[]> {
	const entries = await readdir(dir, { withFileTypes: true });
	const nodes: FsNode[] = [];
	for (const entry of entries) {
		if (isIgnored(entry.name)) continue;
		const absolute = join(dir, entry.name);
		const path = relative(root, absolute).split(/[\\/]/).join("/");
		const type = await entryType(absolute, entry);
		if (type.isDirectory()) {
			nodes.push({
				kind: "directory",
				name: entry.name,
				path,
				children: await readChildren(root, absolute),
			});
		} else if (type.isFile()) {
			nodes.push({ kind: "file", name: entry.name, path });
		}
	}
	// Dossiers d'abord, puis ordre alphabétique « naturel » (chapter2 < chapter10).
	return nodes.sort((a, b) =>
		a.kind !== b.kind
			? a.kind === "directory"
				? -1
				: 1
			: a.name.localeCompare(b.name, undefined, { numeric: true }),
	);
}

async function readTree(root: string): Promise<FsRoot> {
	return {
		kind: "directory",
		name: basename(root),
		path: "",
		children: await readChildren(root, root),
	};
}

function close(id: number): void {
	const project = projects.get(id);
	if (!project) return;
	project.watcher.close();
	if (project.timer) clearTimeout(project.timer);
	projects.delete(id);
}

function projectOf(sender: WebContents): OpenProject {
	const project = projects.get(sender.id);
	if (!project) throw new ProjectFsError("noProject");
	return project;
}

function rootOf(sender: WebContents): string {
	return projectOf(sender).root;
}

/** Dossier et fichier d'entrée du projet ouvert dans une fenêtre. */
export function projectLocation(sender: WebContents): {
	root: string;
	file: string;
} {
	const { root, file } = projectOf(sender);
	return { root, file };
}

/** Lecture des fichiers du projet ouvert dans une fenêtre, et d'eux seuls. */
export function projectReader(sender: WebContents): {
	readConfig: () => Promise<string>;
	readFile: (path: string) => Promise<string>;
} {
	return {
		readConfig: async () => readFile(projectOf(sender).file, "utf8"),
		readFile: async (path) => readFile(resolveInRoot(sender, path), "utf8"),
	};
}

/**
 * Chemin absolu d'un chemin relatif à la racine du projet. Refuse tout ce qui
 * en sort (« .. », chemin absolu) et, sauf allowRoot, la racine elle-même.
 */
function resolveInRoot(
	sender: WebContents,
	path: unknown,
	allowRoot = false,
): string {
	if (typeof path !== "string") throw new ProjectFsError("invalidPath");
	const root = rootOf(sender);
	const absolute = resolve(root, ...path.split("/"));
	const fromRoot = relative(root, absolute);
	if (fromRoot.startsWith("..") || isAbsolute(fromRoot)) {
		throw new ProjectFsError("invalidPath", path);
	}
	if (fromRoot === "" && !allowRoot) {
		throw new ProjectFsError("invalidPath", "racine du projet");
	}
	return absolute;
}

async function exists(path: string): Promise<boolean> {
	try {
		await stat(path);
		return true;
	} catch {
		return false;
	}
}

async function open(
	sender: WebContents,
	projectFile: unknown,
): Promise<FsRoot> {
	if (typeof projectFile !== "string" || !isProjectFile(projectFile)) {
		throw new ProjectFsError("invalidProjectFile");
	}
	if (!(await stat(projectFile)).isFile()) {
		throw new ProjectFsError("invalidProjectFile", projectFile);
	}
	// Avant toute autre action : on pourrait abîmer un format inconnu.
	const format = parseProjectFormat(await readFile(projectFile, "utf8"));
	if (format !== null && format > PROJECT_FORMAT) {
		throw new ProjectFsError("newerFormat", `format ${format}`);
	}

	const root = dirname(resolve(projectFile));
	const { id } = sender;
	close(id);

	const watcher = watch(root, { recursive: true }, (_event, filename) => {
		if (filename?.split(/[\\/]/).some(isIgnored)) return;
		const project = projects.get(id);
		if (!project) return;
		if (project.timer) clearTimeout(project.timer);
		project.timer = setTimeout(async () => {
			project.timer = null;
			try {
				const tree = await readTree(root);
				// Le projet a pu être fermé ou remplacé pendant la lecture.
				if (projects.get(id) === project && !sender.isDestroyed()) {
					sender.send("projectFs:changed", tree);
				}
			} catch (error) {
				console.error(error);
			}
		}, WATCH_DEBOUNCE_MS);
	});
	watcher.on("error", (error) => console.error(error));

	if (!trackedContents.has(id)) {
		trackedContents.add(id);
		sender.once("destroyed", () => {
			trackedContents.delete(id);
			close(id);
		});
	}
	projects.set(id, {
		root,
		file: resolve(projectFile),
		watcher,
		timer: null,
	});

	const tree = await readTree(root);
	// L'historique ne doit pas empêcher l'ouverture.
	addRecentProject(resolve(projectFile)).catch((error) => console.error(error));
	return tree;
}

/**
 * Écrit la langue du texte dans le fichier .passage du projet ouvert, relu
 * juste avant. Échoue sans rien écrire si ce fichier est invalide.
 */
export async function writeProjectLanguage(
	sender: WebContents,
	language: string,
): Promise<void> {
	const project = projectOf(sender);
	await runExclusive(project.root, async () => {
		const content = await readFile(project.file, "utf8");
		const written = setProjectLanguage(content, language);
		if (written !== content) await writeAtomic(project.file, written);
	});

	// Sans attendre le watcher, qui peut manquer ce changement sous Linux.
	// Une erreur ici n'est pas un échec : la langue est bien enregistrée.
	try {
		const tree = await readTree(project.root);
		if (projects.get(sender.id) === project && !sender.isDestroyed()) {
			sender.send("projectFs:changed", tree);
		}
	} catch (error) {
		console.error(error);
	}
}

// Codes système traduisibles pour l'utilisateur ; les autres donnent « unknown ».
const SYSTEM_ERRORS: Record<string, ProjectFsErrorCode> = {
	ENOENT: "notFound",
	EEXIST: "alreadyExists",
	EACCES: "permissionDenied",
	EPERM: "permissionDenied",
	EROFS: "permissionDenied",
	ENOSPC: "diskFull",
	EDQUOT: "diskFull",
};

function toProjectFsError(error: unknown): ProjectFsError {
	if (error instanceof ProjectFsError) return error;
	const { code = "", message = String(error) } = error as NodeJS.ErrnoException;
	return new ProjectFsError(SYSTEM_ERRORS[code] ?? "unknown", message, {
		cause: error,
	});
}

/** ipcMain.handle dont toutes les erreurs portent un ProjectFsErrorCode. */
function handle<Args extends unknown[]>(
	channel: string,
	listener: (event: IpcMainInvokeEvent, ...args: Args) => unknown,
): void {
	ipcMain.handle(channel, async (event, ...args) => {
		try {
			return await listener(event, ...(args as Args));
		} catch (error) {
			throw toProjectFsError(error);
		}
	});
}

/**
 * Écriture dans le projet de la fenêtre : elle attend la fin d'une restauration
 * lancée par une autre fenêtre sur le même dossier. Les chemins sont résolus
 * avant l'attente, car la fenêtre peut se fermer ou changer de projet.
 */
function writeIn(sender: WebContents, task: () => Promise<void>) {
	return runExclusive(rootOf(sender), task);
}

/** Opération sur les tomes du projet de la fenêtre, dans la même file. */
function updateBooks<T>(
	sender: WebContents,
	task: (project: BookProject) => Promise<T>,
): Promise<T> {
	const { root, file } = projectOf(sender);
	const readFolders = async () => listBookFolders(await readTree(root));
	return runExclusive(root, () => task({ root, file, readFolders }));
}

export function setupProjectFsIpc(): void {
	handle("projectFs:open", (event, projectFile: unknown) =>
		open(event.sender, projectFile),
	);
	handle("projectFs:close", (event) => close(event.sender.id));
	handle("projectFs:readTree", (event) => readTree(rootOf(event.sender)));
	handle("projectFs:readFile", (event, path: unknown) =>
		readFile(resolveInRoot(event.sender, path), "utf8"),
	);
	handle("projectFs:writeFile", (event, path: unknown, content: unknown) => {
		if (typeof content !== "string") throw new ProjectFsError("invalidContent");
		const file = resolveInRoot(event.sender, path);
		return writeIn(event.sender, () => writeAtomic(file, content));
	});
	handle(
		"projectFs:createFile",
		(event, path: unknown, content: unknown = "") => {
			if (typeof content !== "string")
				throw new ProjectFsError("invalidContent");
			const file = resolveInRoot(event.sender, path);
			return writeIn(event.sender, async () => {
				await mkdir(dirname(file), { recursive: true });
				// wx : échoue si le fichier existe déjà.
				await writeFile(file, content, { encoding: "utf8", flag: "wx" });
			});
		},
	);
	handle("projectFs:createDirectory", (event, path: unknown) => {
		const dir = resolveInRoot(event.sender, path);
		return writeIn(event.sender, async () => {
			if (await exists(dir))
				throw new ProjectFsError("alreadyExists", String(path));
			await mkdir(dir, { recursive: true });
		});
	});
	handle("projectFs:listDirectory", (event, path: unknown) =>
		listDirectory(resolveInRoot(event.sender, path)),
	);
	handle("projectFs:rename", (event, from: unknown, to: unknown) => {
		const source = resolveInRoot(event.sender, from);
		const target = resolveInRoot(event.sender, to);
		return writeIn(event.sender, async () => {
			// rename écraserait la cible sans prévenir.
			if (await exists(target))
				throw new ProjectFsError("alreadyExists", String(to));
			await mkdir(dirname(target), { recursive: true });
			await rename(source, target);
		});
	});
	handle("projectFs:listDrafts", (event) => listDrafts(rootOf(event.sender)));
	handle("projectFs:writeDraft", (event, id: unknown, content: unknown) => {
		if (typeof content !== "string") throw new ProjectFsError("invalidContent");
		return writeDraft(rootOf(event.sender), id, content);
	});
	handle("projectFs:removeDraft", (event, id: unknown) =>
		removeDraft(rootOf(event.sender), id),
	);
	// Corbeille de l'OS plutôt que suppression définitive : rien n'est perdu.
	handle("projectFs:delete", (event, path: unknown) => {
		const target = resolveInRoot(event.sender, path);
		return writeIn(event.sender, () => shell.trashItem(target));
	});
	handle("projectFs:createBook", (event, title: string) =>
		updateBooks(event.sender, (project) => createBook(project, title)),
	);
	handle("projectFs:moveBook", (event, name: string, target: BookTarget) =>
		updateBooks(event.sender, (project) => moveBook(project, name, target)),
	);
	handle(
		"projectFs:deleteBook",
		(event, name: string, expected: DirectoryEntry[]) =>
			updateBooks(event.sender, (project) =>
				deleteBook(project, name, expected, (path) => shell.trashItem(path)),
			),
	);
	handle("projectFs:unlistBook", (event, name: string) =>
		updateBooks(event.sender, (project) => unlistBook(project, name)),
	);
}
