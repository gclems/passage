import { setDocumentField } from "@shared/document-fields";
import { docToMarkdown, parseMarkdown } from "@shared/markdown";
import { projectFsErrorCode } from "@shared/project-fs-error";

import {
	isSummaryUnsaved,
	isUnsaved,
	useOpenDocumentsStore,
} from "@/stores/open-documents";

export type CurrentDocument = {
	/** Contenu du fichier s'il était enregistré maintenant, null s'il n'existe plus. */
	content: string | null;
	/** true si l'éditeur ou la fiche a des changements pas encore écrits. */
	isUnsaved: boolean;
};

/** État actuel d'un document, saisie en cours comprise. N'écrit rien. */
export async function readCurrentDocument(
	path: string,
): Promise<CurrentDocument> {
	let content: string | null = null;
	try {
		content = await window.api.projectFs.readFile(path);
	} catch (error) {
		if (projectFsErrorCode(error) !== "notFound") throw error;
	}
	// Lus après l'attente, pour la saisie la plus récente.
	const { documents, summaries } = useOpenDocumentsStore.getState();
	const document = documents[path];
	const summary = summaries[path];
	const isTextUnsaved = document !== undefined && isUnsaved(document);
	const isFieldUnsaved = summary !== undefined && isSummaryUnsaved(summary);
	if (content !== null && isFieldUnsaved) {
		try {
			content = setDocumentField(content, "summary", summary.text.trim());
		} catch (error) {
			// En-tête invalide : la fiche le signale déjà.
			console.error(error);
		}
	}
	if (content !== null && isTextUnsaved) {
		const { body } = parseMarkdown(content);
		const header = content.slice(0, content.length - body.length);
		content = `${header}${header && "\n"}${docToMarkdown(document.doc.toJSON())}`;
	}
	return { content, isUnsaved: isTextUnsaved || isFieldUnsaved };
}
