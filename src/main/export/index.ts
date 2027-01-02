import { existsSync } from "node:fs";
import { basename, extname, join } from "node:path";

import { toReadableFileName } from "@shared/file-name";
import {
	app,
	BrowserWindow,
	dialog,
	ipcMain,
	net,
	shell,
	type WebContents,
} from "electron";

import type {
	ExportFormat,
	ExportProgress,
	ExportRequest,
	ExportResult,
	PreviewRequest,
	PreviewResult,
} from "../../preload/exporter";
import { getLocale, i18n } from "../locale";
import { projectReader } from "../project-fs";
import { ExportError, toExportError } from "./export-error";
import type { Exporter } from "./exporter";
import { createPandocExporter } from "./pandoc-exporter";
import { findPandocRelease } from "./pandoc-release";
import { previewBook } from "./preview";
import { readExportBook } from "./read-book";
import { writeTarget } from "./write-target";

const FORMATS: ExportFormat[] = ["docx", "epub"];

// La progression d'un téléchargement arrive par centaines de morceaux.
const PROGRESS_INTERVAL_MS = 100;

// Export en cours et dernier fichier exporté de chaque fenêtre, par l'id des
// webContents : le renderer ne donne ni ne reçoit de chemin.
const running = new Map<number, AbortController>();
const exported = new Map<number, string>();

function createExporter(): Exporter {
	const release = findPandocRelease(process.platform, process.arch);
	if (!release) throw new ExportError("unsupportedPlatform");
	return createPandocExporter({
		release,
		root: join(app.getPath("userData"), "pandoc"),
		// Hors de l'asar, que Pandoc ne sait pas lire (cf. asarUnpack).
		resources: join(app.getAppPath(), "resources", "export").replace(
			"app.asar",
			"app.asar.unpacked",
		),
		download: (url, options) => net.fetch(url, options),
		getFallbackLanguage: getLocale,
	});
}

/** Demande où enregistrer. Renvoie null si l'auteur annule. */
async function pickTarget(
	window: BrowserWindow,
	title: string,
	format: ExportFormat,
): Promise<string | null> {
	const extension = `.${format}`;
	let defaultPath = `${toReadableFileName(title) || "export"}${extension}`;
	for (;;) {
		const { canceled, filePath } = await dialog.showSaveDialog(window, {
			defaultPath,
			filters: [
				{
					name: i18n.t(`project.export.formats.${format}`),
					extensions: [format],
				},
			],
			properties: ["createDirectory", "showOverwriteConfirmation"],
		});
		if (canceled || !filePath) return null;
		if (extname(filePath).toLowerCase() === extension) return filePath;
		// L'extension manque : le système n'a pas pu demander s'il faut remplacer
		// le fichier complet. S'il existe, on repose la question avec son vrai nom.
		defaultPath = filePath + extension;
		if (!existsSync(defaultPath)) return defaultPath;
	}
}

async function exportBook(
	sender: WebContents,
	window: BrowserWindow,
	request: ExportRequest,
	signal: AbortSignal,
): Promise<ExportResult> {
	const { book: name, format, acceptedMissing, allowDownload } = request;
	if (!FORMATS.includes(format)) throw new ExportError("unknown", "format");

	const { book, missing } = await readExportBook(projectReader(sender), name);
	if (missing.some(({ id }) => !acceptedMissing.includes(id))) {
		return { status: "missingDocuments", documents: missing };
	}
	if (book.nodes.length === 0) throw new ExportError("emptyBook");

	let lastSent = 0;
	const send = (progress: ExportProgress): void => {
		const now = Date.now();
		if (
			progress.step === "download" &&
			progress.received < progress.total &&
			now - lastSent < PROGRESS_INTERVAL_MS
		) {
			return;
		}
		lastSent = now;
		if (!signal.aborted && !sender.isDestroyed()) {
			sender.send("exporter:progress", progress);
		}
	};

	const exporter = createExporter();
	if (!(await exporter.isInstalled())) {
		if (!allowDownload) {
			return { status: "pandocRequired", ...exporter.download };
		}
		await exporter.install(signal, send);
	}

	signal.throwIfAborted();
	const target = await pickTarget(window, book.title, format);
	signal.throwIfAborted();
	if (!target) return { status: "cancelled" };

	send({ step: "convert" });
	const content = await exporter.convert(book, format, signal);
	signal.throwIfAborted();
	await writeTarget(target, content);
	exported.set(sender.id, target);
	return { status: "done", name: basename(target) };
}

export function setupExporter(): void {
	app.on("web-contents-created", (_event, contents) => {
		const { id } = contents;
		contents.once("destroyed", () => {
			running.get(id)?.abort();
			exported.delete(id);
		});
	});

	ipcMain.handle(
		"exporter:export",
		async (event, request: ExportRequest): Promise<ExportResult> => {
			const { sender } = event;
			const window = BrowserWindow.fromWebContents(sender);
			if (!window) return { status: "cancelled" };
			running.get(sender.id)?.abort();
			const controller = new AbortController();
			running.set(sender.id, controller);
			try {
				return await exportBook(sender, window, request, controller.signal);
			} catch (error) {
				if (controller.signal.aborted) return { status: "cancelled" };
				console.error(error);
				return { status: "error", code: toExportError(error).code };
			} finally {
				if (running.get(sender.id) === controller) running.delete(sender.id);
			}
		},
	);
	ipcMain.handle(
		"exporter:preview",
		({ sender }, request: PreviewRequest): Promise<PreviewResult> =>
			previewBook(projectReader(sender), request, getLocale()),
	);
	ipcMain.on("exporter:cancel", (event) =>
		running.get(event.sender.id)?.abort(),
	);
	ipcMain.on("exporter:showInFolder", (event) => {
		const target = exported.get(event.sender.id);
		if (target) shell.showItemInFolder(target);
	});
}
