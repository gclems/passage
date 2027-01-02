import { bookPath } from "@shared/project";

import { saveDocuments } from "@/routes/project/-hooks/save-documents";

type ExportRequest = Parameters<Window["api"]["exporter"]["export"]>[0];
export type ExportFormat = ExportRequest["format"];

export type ExportOutcome =
	| Awaited<ReturnType<Window["api"]["exporter"]["export"]>>
	/** Textes changés aussi hors de Passage : ConflictDialog pose la question. */
	| { status: "conflict" }
	/** files : chemins des textes qui n'ont pas pu être enregistrés. */
	| { status: "saveFailed"; files: string[] };

/**
 * Enregistre les textes modifiés, avant que le main ne lise un tome sur le
 * disque. Renvoie ce qui empêche un texte du tome d'y être à jour, ou null.
 */
export async function saveBook(
	book: string,
): Promise<Extract<
	ExportOutcome,
	{ status: "conflict" | "saveFailed" }
> | null> {
	const { failed, conflicts } = await saveDocuments();
	const isInBook = (path: string) => path.startsWith(`${bookPath(book)}/`);
	if (conflicts.some(isInBook)) return { status: "conflict" };
	const files = failed.filter(isInBook);
	return files.length > 0 ? { status: "saveFailed", files } : null;
}

/**
 * Enregistre les textes modifiés, puis exporte un tome, ou rien si l'un des
 * siens n'est pas à jour. signal : arrêt demandé. Une fois l'export lancé, c'est
 * exporter.cancel qui l'arrête.
 */
export async function exportBook(
	request: ExportRequest,
	signal: AbortSignal,
): Promise<ExportOutcome> {
	const problem = await saveBook(request.book);
	if (signal.aborted) return { status: "cancelled" };
	return problem ?? window.api.exporter.export(request);
}
