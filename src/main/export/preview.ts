import type { PreviewRequest, PreviewResult } from "../../preload/exporter";
import { checkFormat } from "./check-format";
import { toExportError } from "./export-error";
import { bookToPandoc } from "./pandoc-ast";
import { type ProjectReader, readExportBook } from "./read-book";

/**
 * Le document qu'un export donnerait à Pandoc : l'aperçu ne peut pas différer de
 * l'export sur le contenu. Rien n'est écrit, ni téléchargé.
 */
export async function previewBook(
	reader: ProjectReader,
	{ book: name, format }: PreviewRequest,
	fallbackLanguage: string,
): Promise<PreviewResult> {
	try {
		checkFormat(format);
		const { book, missing } = await readExportBook(reader, name);
		const { document } = bookToPandoc(
			book,
			book.language ?? fallbackLanguage,
			format,
		);
		return { status: "done", document, missing };
	} catch (error) {
		console.error(error);
		return { status: "error", code: toExportError(error).code };
	}
}
