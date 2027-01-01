import {
	type ChildProcess,
	type ExecFileException,
	execFile,
} from "node:child_process";
import { readFile, rm } from "node:fs/promises";
import { join } from "node:path";

import type { ExportErrorCode } from "../../preload/exporter";
import { ExportError } from "./export-error";
import type { Exporter } from "./exporter";
import {
	type Download,
	installPandoc,
	isPandocDamaged,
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
				if (
					error instanceof ExportError &&
					error.code === "pandocUnusable" &&
					// Sain, il reste : la cause peut être passagère (antivirus, mémoire).
					(await isPandocDamaged(directory, release))
				) {
					// Le prochain essai le téléchargera à nouveau.
					await rm(directory, {
						recursive: true,
						force: true,
						maxRetries: 3,
					}).catch((cleanupError) => console.error(cleanupError));
					throw new ExportError("pandocDamaged", error.message, {
						cause: error,
					});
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

// Pandoc sort avec un code inférieur à 100. Un plantage donne un signal ou, sous
// Windows, une grande valeur (0xC0000005…).
const MAX_EXIT_CODE = 255;

/**
 * Lance l'exécutable sans shell. Renvoie ce qu'il écrit sur sa sortie.
 * pandocUnusable : il ne démarre pas, plante, ou n'écrit rien.
 */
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
		let child: ChildProcess;
		const onExit = (
			error: ExecFileException | null,
			stdout: Buffer,
			stderr: Buffer,
		): void => {
			const fail = (code: ExportErrorCode) =>
				reject(
					new ExportError(code, stderr.toString("utf8") || error?.message, {
						cause: error,
					}),
				);
			if (signal.aborted) {
				reject(signal.reason);
			} else if (!error) {
				if (stdout.length > 0) resolve(stdout);
				else fail("pandocUnusable");
			} else if (child.pid === undefined) {
				fail("pandocUnusable");
			} else if (error.killed) {
				// Arrêté par Node : délai dépassé, ou sortie démesurée.
				fail(typeof error.code === "string" ? "conversionFailed" : "timeout");
			} else if (error.signal || Number(error.code) > MAX_EXIT_CODE) {
				fail("pandocUnusable");
			} else {
				fail("conversionFailed");
			}
		};
		try {
			child = execFile(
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
				onExit,
			);
		} catch (error) {
			// Certains refus du système arrivent ici, surtout sous Windows : accès
			// refusé par un antivirus, exécutable invalide.
			reject(
				new ExportError("pandocUnusable", String(error), { cause: error }),
			);
			return;
		}
		// Pandoc arrêté avant d'avoir tout lu : l'erreur utile est ci-dessus.
		child.stdin?.on("error", () => undefined);
		child.stdin?.end(input);
	});
}
