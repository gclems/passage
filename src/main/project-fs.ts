import { randomBytes } from "node:crypto";
import { type FSWatcher, watch } from "node:fs";
import {
	mkdir,
	readdir,
	readFile,
	rename,
	rm,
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

import { isProjectFile } from "@shared/project";
import { ipcMain, shell, type WebContents } from "electron";

import type { FsNode, FsRoot } from "../preload/project-fs";
import { addRecentProject } from "./recent-projects";

// Délai de regroupement des événements du watcher : une écriture atomique ou
// un checkout Git en produisent des dizaines d'affilée.
const WATCH_DEBOUNCE_MS = 100;

// Suffixe des fichiers temporaires de l'écriture atomique, ignorés partout.
const TEMP_SUFFIX = ".passage-tmp";

// Jamais montrés au renderer : Git, état local de l'application, bruit de l'OS.
const IGNORED_NAMES = new Set([".git", ".passage", ".DS_Store", "Thumbs.db"]);

function isIgnored(name: string): boolean {
	return IGNORED_NAMES.has(name) || name.endsWith(TEMP_SUFFIX);
}

type OpenProject = {
	root: string;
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
		if (entry.isDirectory()) {
			nodes.push({
				kind: "directory",
				name: entry.name,
				path,
				children: await readChildren(root, absolute),
			});
		} else if (entry.isFile()) {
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

function rootOf(sender: WebContents): string {
	const project = projects.get(sender.id);
	if (!project) throw new Error("Aucun projet ouvert dans cette fenêtre.");
	return project.root;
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
	if (typeof path !== "string") throw new Error("Chemin invalide.");
	const root = rootOf(sender);
	const absolute = resolve(root, ...path.split("/"));
	const fromRoot = relative(root, absolute);
	if (fromRoot.startsWith("..") || isAbsolute(fromRoot)) {
		throw new Error(`Chemin hors du projet : ${path}`);
	}
	if (fromRoot === "" && !allowRoot) {
		throw new Error("Opération impossible sur la racine du projet.");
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

/**
 * Écrit dans un fichier temporaire puis le renomme : un plantage en cours
 * d'écriture ne laisse jamais un fichier tronqué.
 */
async function writeAtomic(file: string, content: string): Promise<void> {
	await mkdir(dirname(file), { recursive: true });
	const temp = `${file}.${randomBytes(4).toString("hex")}${TEMP_SUFFIX}`;
	try {
		await writeFile(temp, content, "utf8");
		await rename(temp, file);
	} catch (error) {
		await rm(temp, { force: true });
		throw error;
	}
}

async function open(
	sender: WebContents,
	projectFile: unknown,
): Promise<FsRoot> {
	if (typeof projectFile !== "string" || !isProjectFile(projectFile)) {
		throw new Error("Fichier de projet invalide.");
	}
	if (!(await stat(projectFile)).isFile()) {
		throw new Error(`Fichier de projet introuvable : ${projectFile}`);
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
	projects.set(id, { root, watcher, timer: null });

	const tree = await readTree(root);
	// L'historique ne doit pas empêcher l'ouverture.
	addRecentProject(resolve(projectFile)).catch((error) => console.error(error));
	return tree;
}

export function setupProjectFsIpc(): void {
	ipcMain.handle("projectFs:open", (event, projectFile: unknown) =>
		open(event.sender, projectFile),
	);
	ipcMain.handle("projectFs:close", (event) => close(event.sender.id));
	ipcMain.handle("projectFs:readTree", (event) =>
		readTree(rootOf(event.sender)),
	);
	ipcMain.handle("projectFs:readFile", (event, path: unknown) =>
		readFile(resolveInRoot(event.sender, path), "utf8"),
	);
	ipcMain.handle(
		"projectFs:writeFile",
		(event, path: unknown, content: unknown) => {
			if (typeof content !== "string") throw new Error("Contenu invalide.");
			return writeAtomic(resolveInRoot(event.sender, path), content);
		},
	);
	ipcMain.handle(
		"projectFs:createFile",
		async (event, path: unknown, content: unknown = "") => {
			if (typeof content !== "string") throw new Error("Contenu invalide.");
			const file = resolveInRoot(event.sender, path);
			await mkdir(dirname(file), { recursive: true });
			// wx : échoue si le fichier existe déjà.
			await writeFile(file, content, { encoding: "utf8", flag: "wx" });
		},
	);
	ipcMain.handle("projectFs:createDirectory", async (event, path: unknown) => {
		const dir = resolveInRoot(event.sender, path);
		if (await exists(dir)) throw new Error(`Existe déjà : ${path}`);
		await mkdir(dir, { recursive: true });
	});
	ipcMain.handle(
		"projectFs:rename",
		async (event, from: unknown, to: unknown) => {
			const source = resolveInRoot(event.sender, from);
			const target = resolveInRoot(event.sender, to);
			// rename écraserait la cible sans prévenir.
			if (await exists(target)) throw new Error(`Existe déjà : ${to}`);
			await mkdir(dirname(target), { recursive: true });
			await rename(source, target);
		},
	);
	// Corbeille de l'OS plutôt que suppression définitive : rien n'est perdu.
	ipcMain.handle("projectFs:delete", (event, path: unknown) =>
		shell.trashItem(resolveInRoot(event.sender, path)),
	);
}
