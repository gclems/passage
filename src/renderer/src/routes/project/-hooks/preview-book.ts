import {
	type ExportOutcome,
	saveBook,
} from "@/routes/project/-hooks/export-book";

type Exporter = Window["api"]["exporter"];
type PreviewRequest = Parameters<Exporter["preview"]>[0];

export type PreviewOutcome =
	| Awaited<ReturnType<Exporter["preview"]>>
	| Extract<ExportOutcome, { status: "conflict" | "saveFailed" }>;

/**
 * Enregistre les textes modifiés, puis lit un tome tel qu'il serait exporté.
 * Renvoie null si signal a été abandonné entre-temps : l'auteur a demandé un
 * autre tome ou un autre format, ou fermé l'aperçu.
 */
export async function previewBook(
	request: PreviewRequest,
	signal: AbortSignal,
): Promise<PreviewOutcome | null> {
	let outcome: PreviewOutcome;
	try {
		const problem = await saveBook(request.book);
		if (signal.aborted) return null;
		outcome = problem ?? (await window.api.exporter.preview(request));
	} catch (error) {
		console.error(error);
		outcome = { status: "error", code: "unknown" };
	}
	return signal.aborted ? null : outcome;
}
