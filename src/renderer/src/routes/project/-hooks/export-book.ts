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
 * Enregistre les textes modifiés, puis exporte un tome. Le main lit le disque :
 * si un texte du tome n'y est pas à jour, rien n'est exporté. signal : arrêt
 * demandé. Une fois l'export lancé, c'est exporter.cancel qui l'arrête.
 */
export async function exportBook(
	request: ExportRequest,
	signal: AbortSignal,
): Promise<ExportOutcome> {
	const { failed, conflicts } = await saveDocuments();
	if (signal.aborted) return { status: "cancelled" };
	const isInBook = (path: string) =>
		path.startsWith(`${bookPath(request.book)}/`);
	if (conflicts.some(isInBook)) return { status: "conflict" };
	const files = failed.filter(isInBook);
	if (files.length > 0) return { status: "saveFailed", files };
	return window.api.exporter.export(request);
}
