import { execFile } from "node:child_process";
import { readFile, rm } from "node:fs/promises";
import { join } from "node:path";

import { ExportError } from "./export-error";
import type { Exporter } from "./exporter";
import {
	type Download,
	installPandoc,
	isPandocInstalled,
	pandocExecutable,
} from "./install-pandoc";
import { bookToPandoc } from "./pandoc-ast";
import { PANDOC_VERSION, type PandocRelease } from "./pandoc-release";

const TIMEOUT_MS = 120_000;

// Bien au-delà d'un roman : borne la mémoire, pas l'auteur.
const MAX_OUTPUT = 512 * 1024 * 1024;

export type PandocExporterOptions = {
	release: PandocRelease;
	/** Dossier des installations de Pandoc, propre à Passage. */
	root: string;
	/** Dossier de reference.docx et epub.css. */
	resources: string;
	download: Download;
	/** Langue à défaut de celle du projet. */
	getFallbackLanguage: () => string;
	timeoutMs?: number;
};

/** Exporter qui lance Pandoc, téléchargé une fois pour toutes (SPEC §6.6). */
export function createPandocExporter({
	release,
	root,
	resources,
	download,
	getFallbackLanguage,
	timeoutMs = TIMEOUT_MS,
}: PandocExporterOptions): Exporter {
	const directory = join(root, PANDOC_VERSION);

	return {
		download: { version: PANDOC_VERSION, size: release.size },
		isInstalled: () => isPandocInstalled(directory, release),
		install: (signal, onProgress) =>
			installPandoc({
				release,
				directory,
				download,
				signal,
				onDownload: (received) =>
					onProgress({ step: "download", received, total: release.size }),
				onInstall: () => onProgress({ step: "install" }),
			}),
		async convert(book, format, signal) {
			const { document, depth } = bookToPandoc(
				book,
				book.language ?? getFallbackLanguage(),
				format,
			);
			try {
				return await runPandoc(pandocExecutable(directory, release), {
					args: [
						"--from=json",
						"--standalone",
						"--sandbox",
						"--wrap=none",
						"--output=-",
						// Ignore les réglages et modèles d'un Pandoc de l'utilisateur.
						`--data-dir=${directory}`,
						...(format === "docx"
							? docxArguments()
							: epubArguments(
									depth,
									await readFile(join(resources, "epub.css"), "utf8"),
								)),
					],
					input: JSON.stringify(document),
					directory: resources,
					signal,
					timeoutMs,
				});
			} catch (error) {
				if (error instanceof ExportError && error.code === "pandocUnusable") {
					// Abîmé ou incomplet : le prochain essai le téléchargera à nouveau.
					await rm(directory, { recursive: true, force: true }).catch(
						(cleanupError) => console.error(cleanupError),
					);
				}
				throw error;
			}
		},
	};
}

function docxArguments(): string[] {
	// Nom relatif au dossier resources, où Pandoc est lancé.
	return ["--to=docx", "--reference-doc=reference.docx"];
}

function epubArguments(depth: number, css: string): string[] {
	// Un fichier, donc une nouvelle page, par titre.
	const level = Math.max(depth, 1);
	// Dans chaque page : avec --sandbox, Pandoc ne peut pas lire --css.
	const rules = css
		.replace(/\/\*[\s\S]*?\*\//g, "")
		.replace(/\s+/g, " ")
		.trim();
	return [
		"--to=epub3",
		`--split-level=${level}`,
		`--toc-depth=${level}`,
		`--variable=header-includes:<style>${rules}</style>`,
	];
}

/** Lance l'exécutable sans shell. Renvoie ce qu'il écrit sur sa sortie. */
export function runPandoc(
	executable: string,
	{
		args,
		input,
		directory,
		signal,
		timeoutMs,
	}: {
		args: string[];
		input: string;
		/** Dossier de travail. */
		directory: string;
		signal: AbortSignal;
		timeoutMs: number;
	},
): Promise<Buffer> {
	return new Promise((resolve, reject) => {
		const child = execFile(
			executable,
			args,
			{
				cwd: directory,
				encoding: "buffer",
				maxBuffer: MAX_OUTPUT,
				shell: false,
				signal,
				timeout: timeoutMs,
				windowsHide: true,
			},
			(error, stdout, stderr) => {
				if (signal.aborted) {
					reject(signal.reason);
				} else if (!error) {
					resolve(stdout);
				} else if (child.pid === undefined) {
					reject(
						new ExportError("pandocUnusable", error.message, { cause: error }),
					);
				} else if (error.killed && typeof error.code !== "string") {
					reject(new ExportError("timeout"));
				} else {
					reject(
						new ExportError("conversionFailed", stderr.toString("utf8"), {
							cause: error,
						}),
					);
				}
			},
		);
		// Pandoc arrêté avant d'avoir tout lu : l'erreur utile est ci-dessus.
		child.stdin?.on("error", () => undefined);
		child.stdin?.end(input);
	});
}
