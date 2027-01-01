import {
	cp,
	mkdir,
	readdir,
	readFile,
	rename,
	rm,
	rmdir,
	stat,
	writeFile,
} from "node:fs/promises";
import { basename, dirname, join } from "node:path";

import {
	createDocumentId,
	documentFile,
	type ManuscriptEntry,
	parseManuscript,
	stringifyManuscript,
} from "@shared/manuscript";
import {
	documentTitle,
	parseMarkdown,
	stringifyMarkdown,
} from "@shared/markdown/front-matter";
import {
	BOOKS_DIRECTORY,
	MANUSCRIPT_FILE,
	PROJECT_EXTENSION,
} from "@shared/project";
import { app, ipcMain } from "electron";
import type { ParseKeys } from "i18next";
import { type Document, parseDocument, visit } from "yaml";

import type {
	NewProjectCheck,
	NewProjectError,
	NewProjectInput,
	NewProjectResult,
} from "../preload/project";
import { i18n } from "./locale";
import { tempPath } from "./write-atomic";

// Arborescence copiée telle quelle dans chaque nouveau projet. En production,
// resources/ est dépaqueté hors de l'asar (cf. asarUnpack dans electron-builder.yml).
const TEMPLATE_DIR = join(
	app.getAppPath(),
	"resources",
	"project-template",
).replace("app.asar", "app.asar.unpacked");

// Fichier d'entrée du modèle, renommé d'après le titre du livre à la création.
const TEMPLATE_ENTRY = `project.${PROJECT_EXTENSION}`;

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
		errors.push({ field: "path", code: "pathNotFound" });
	}

	const name = toFolderName(title);
	if (name === "") {
		errors.push({ field: "title", code: "invalidTitle" });
	}

	if (!parentExists || name === "") return { targetPath: null, errors };

	const targetPath = join(path, name);
	try {
		const target = await stat(targetPath);
		if (!target.isDirectory()) {
			errors.push({ field: "title", code: "fileExists", params: { name } });
		} else if ((await readdir(targetPath)).length > 0) {
			errors.push({ field: "title", code: "folderNotEmpty", params: { name } });
		}
	} catch (error) {
		if ((error as NodeJS.ErrnoException).code !== "ENOENT") {
			errors.push({ field: "path", code: "pathUnreadable" });
		}
	}

	return { targetPath, errors };
}

// ${clé} : valeur fournie à la création, ${t:clé} : traduction dans la langue
// courante. Syntaxe choisie pour rester un scalaire YAML que les formateurs ne
// réécrivent pas (contrairement à {{clé}}, lu comme un objet).
const PLACEHOLDER = /\$\{(t:)?([\w.]+)\}/g;

function fill(content: string, values: Record<string, string>): string {
	return content.replace(
		PLACEHOLDER,
		(match, translate: string | undefined, key: string) => {
			if (translate) return i18n.t(key as ParseKeys);
			return key in values ? values[key] : match;
		},
	);
}

/**
 * Remplit les placeholders des chaînes d'un document YAML. On travaille sur
 * les valeurs et non sur le texte : la lib ajoute les guillemets si une valeur
 * remplie l'exige (« : », « # »…).
 */
function fillYaml(doc: Document, values: Record<string, string>): void {
	visit(doc, {
		Scalar(_, node) {
			if (typeof node.value === "string") {
				node.value = fill(node.value, values);
			}
		},
	});
}

/** Remplace les placeholders des fichiers YAML et Markdown copiés depuis le modèle. */
async function fillPlaceholders(
	dir: string,
	values: Record<string, string>,
): Promise<void> {
	const entries = await readdir(dir, { recursive: true, withFileTypes: true });
	for (const entry of entries) {
		if (!entry.isFile()) continue;

		const file = join(entry.parentPath, entry.name);
		let filled: string;
		const content = await readFile(file, "utf8");
		// Le fichier d'entrée du projet est lui aussi du YAML.
		if (
			entry.name.endsWith(".yaml") ||
			entry.name.endsWith(`.${PROJECT_EXTENSION}`)
		) {
			const doc = parseDocument(content);
			fillYaml(doc, values);
			filled = doc.toString();
		} else if (entry.name.endsWith(".md")) {
			const markdown = parseMarkdown(content);
			fillYaml(markdown.meta, values);
			markdown.body = fill(markdown.body, values);
			filled = stringifyMarkdown(markdown);
		} else {
			continue;
		}
		if (filled !== content) await writeFile(file, filled);
	}
}

/**
 * Donne un identifiant neutre aux documents d'un tome du modèle, qui y portent
 * un nom lisible.
 */
async function assignDocumentIds(bookDir: string): Promise<void> {
	const manuscriptFile = join(bookDir, MANUSCRIPT_FILE);
	const content = await readFile(manuscriptFile, "utf8");
	const manuscript = parseManuscript(content);
	const titles = new Map<string, string>();

	const assign = async (
		entries: ManuscriptEntry[],
	): Promise<ManuscriptEntry[]> => {
		const assigned: ManuscriptEntry[] = [];
		for (const entry of entries) {
			let id = createDocumentId();
			while (titles.has(id)) id = createDocumentId();
			const file = join(bookDir, documentFile(id));
			await rename(join(bookDir, documentFile(entry.id)), file);
			const { meta } = parseMarkdown(await readFile(file, "utf8"));
			titles.set(id, documentTitle(file, meta));
			assigned.push({ id, children: await assign(entry.children) });
		}
		return assigned;
	};
	const story = await assign(manuscript.story);
	await writeFile(
		manuscriptFile,
		stringifyManuscript({ ...manuscript, story }, titles, content),
	);
}

/**
 * Supprime un dossier vide, s'il existe : Windows refuse de renommer vers un
 * dossier existant. Échoue s'il contient quelque chose, rien n'est perdu.
 */
async function removeEmptyDirectory(path: string): Promise<void> {
	try {
		await rmdir(path);
	} catch (error) {
		if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error;
	}
}

async function createProject(
	input: NewProjectInput,
): Promise<NewProjectResult> {
	// On revérifie : le disque a pu changer depuis la dernière validation.
	const { targetPath, errors } = await checkNewProject(input);
	if (!targetPath || errors.length > 0) return { ok: false, errors };

	const projectFileName = `${basename(targetPath)}.${PROJECT_EXTENSION}`;
	// Préparé dans un dossier temporaire voisin, mis en place une fois complet :
	// un échec ne laisse pas de projet partiel, qui bloquerait un nouvel essai.
	const staging = tempPath(dirname(targetPath));
	try {
		await mkdir(staging);
		await cp(TEMPLATE_DIR, staging, {
			recursive: true,
			filter: (src) => basename(src) !== ".gitkeep",
		});
		await rename(join(staging, TEMPLATE_ENTRY), join(staging, projectFileName));
		await fillPlaceholders(staging, {
			title: input.title.trim(),
			language: i18n.language,
		});
		const booksDir = join(staging, BOOKS_DIRECTORY);
		for (const book of await readdir(booksDir)) {
			await assignDocumentIds(join(booksDir, book));
		}
		await removeEmptyDirectory(targetPath);
		await rename(staging, targetPath);
	} catch (error) {
		// Un nettoyage raté ne doit pas masquer l'erreur d'origine.
		await rm(staging, { recursive: true, force: true }).catch((cleanupError) =>
			console.error(cleanupError),
		);
		return {
			ok: false,
			errors: [
				{
					field: "path",
					code: "createFailed",
					params: { reason: (error as Error).message },
				},
			],
		};
	}

	return { ok: true, projectPath: join(targetPath, projectFileName) };
}

export function setupProjectIpc(): void {
	ipcMain.handle("project:check", (_event, input: NewProjectInput) =>
		checkNewProject(input),
	);
	ipcMain.handle("project:create", (_event, input: NewProjectInput) =>
		createProject(input),
	);
}
