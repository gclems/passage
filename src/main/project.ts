import {
	cp,
	mkdir,
	readdir,
	readFile,
	stat,
	writeFile,
} from "node:fs/promises";
import { basename, join } from "node:path";

import { app, ipcMain } from "electron";

import type {
	NewProjectCheck,
	NewProjectError,
	NewProjectInput,
	NewProjectResult,
} from "../preload/project";

// Arborescence copiée telle quelle dans chaque nouveau projet. En production,
// resources/ est dépaqueté hors de l'asar (cf. asarUnpack dans electron-builder.yml).
const TEMPLATE_DIR = join(
	app.getAppPath(),
	"resources",
	"project-template",
).replace("app.asar", "app.asar.unpacked");

const WINDOWS_RESERVED_NAMES = /^(con|prn|aux|nul|com[1-9]|lpt[1-9])(\..*)?$/i;

/** Transforme un titre en nom de dossier valide, en le gardant lisible. */
function toFolderName(title: string): string {
	let name = title
		.normalize("NFC")
		// biome-ignore lint/suspicious/noControlCharactersInRegex: caractères interdits dans un nom de fichier
		.replace(/[/\\:*?"<>|\x00-\x1F]/g, "")
		.replace(/\s+/g, " ")
		.trim()
		.slice(0, 200)
		.replace(/[\s.]+$/, "");

	if (WINDOWS_RESERVED_NAMES.test(name)) name = `${name}_`;
	return name;
}

async function isDirectory(path: string): Promise<boolean> {
	try {
		return (await stat(path)).isDirectory();
	} catch {
		return false;
	}
}

async function checkNewProject({
	title,
	path,
}: NewProjectInput): Promise<NewProjectCheck> {
	const errors: NewProjectError[] = [];

	const parentExists = path !== "" && (await isDirectory(path));
	if (!parentExists) {
		errors.push({ field: "path", message: "Cet emplacement n'existe pas" });
	}

	const name = toFolderName(title);
	if (name === "") {
		errors.push({
			field: "title",
			message: "Ce titre ne permet pas de former un nom de dossier valide",
		});
	}

	if (!parentExists || name === "") return { targetPath: null, errors };

	const targetPath = join(path, name);
	try {
		const target = await stat(targetPath);
		if (!target.isDirectory()) {
			errors.push({
				field: "title",
				message: `Un fichier « ${name} » existe déjà à cet emplacement`,
			});
		} else if ((await readdir(targetPath)).length > 0) {
			errors.push({
				field: "title",
				message: `Le dossier « ${name} » existe déjà et n'est pas vide`,
			});
		}
	} catch (error) {
		if ((error as NodeJS.ErrnoException).code !== "ENOENT") {
			errors.push({
				field: "path",
				message: "Impossible de lire cet emplacement",
			});
		}
	}

	return { targetPath, errors };
}

/** Remplace les {{clé}} des fichiers YAML copiés depuis le modèle. */
async function fillPlaceholders(
	dir: string,
	values: Record<string, string>,
): Promise<void> {
	const entries = await readdir(dir, { recursive: true, withFileTypes: true });
	for (const entry of entries) {
		if (!entry.isFile() || !entry.name.endsWith(".yaml")) continue;

		const file = join(entry.parentPath, entry.name);
		const content = await readFile(file, "utf8");
		const filled = content.replace(/\{\{(\w+)\}\}/g, (match, key: string) =>
			key in values ? values[key] : match,
		);
		if (filled !== content) await writeFile(file, filled);
	}
}

async function createProject(
	input: NewProjectInput,
): Promise<NewProjectResult> {
	// On revérifie : le disque a pu changer depuis la dernière validation.
	const { targetPath, errors } = await checkNewProject(input);
	if (!targetPath || errors.length > 0) return { ok: false, errors };

	try {
		await mkdir(targetPath, { recursive: true });
		// force: false : n'écrase jamais un fichier existant (le dossier cible,
		// lui, peut exister s'il est vide).
		await cp(TEMPLATE_DIR, targetPath, {
			recursive: true,
			force: false,
			filter: (src) => basename(src) !== ".gitkeep",
		});
		// Une chaîne JSON est un scalaire YAML valide : les « : », « # »… du titre restent sûrs.
		await fillPlaceholders(targetPath, {
			title: JSON.stringify(input.title.trim()),
		});
	} catch (error) {
		return {
			ok: false,
			errors: [
				{
					field: "path",
					message: `Impossible de créer le projet : ${(error as Error).message}`,
				},
			],
		};
	}

	return { ok: true, projectPath: targetPath };
}

export function setupProjectIpc(): void {
	ipcMain.handle("project:check", (_event, input: NewProjectInput) =>
		checkNewProject(input),
	);
	ipcMain.handle("project:create", (_event, input: NewProjectInput) =>
		createProject(input),
	);
}
