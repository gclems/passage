import type { ExportFormat } from "../../preload/exporter";
import type { ExportBook } from "./read-book";

export type InstallProgress =
	| { step: "download"; received: number; total: number }
	| { step: "install" };

/** Convertit un tome dans un format d'échange (SPEC §2). */
export interface Exporter {
	/** Ce qu'il faut télécharger une fois, avec l'accord de l'auteur. */
	readonly download: { version: string; size: number };
	isInstalled(): Promise<boolean>;
	install(
		signal: AbortSignal,
		onProgress: (progress: InstallProgress) => void,
	): Promise<void>;
	/** Contenu du fichier à écrire. */
	convert(
		book: ExportBook,
		format: ExportFormat,
		signal: AbortSignal,
	): Promise<Uint8Array>;
}
