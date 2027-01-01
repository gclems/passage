import {
	docToMarkdown,
	documentTitle,
	markdownToDoc,
	parseMarkdown,
} from "@shared/markdown";
import { projectFsErrorCode } from "@shared/project-fs-error";
import { getSchema } from "@tiptap/core";

import { editorExtensions } from "@/routes/project/-components/editor/extensions";
import {
	adoptDraft,
	type Draft,
	listDrafts,
} from "@/routes/project/-hooks/drafts";
import {
	checkExternalChanges,
	enqueue,
} from "@/routes/project/-hooks/save-documents";
import { isUnsaved, useOpenDocumentsStore } from "@/stores/open-documents";

export type RecoverableDraft = Draft & {
	title: string;
	/** true si le fichier du document n'existe plus. */
	missing: boolean;
};

export type RestoreResult = {
	/** Chemins des documents qui n'ont pas pu être restaurés. */
	failed: string[];
	/** Chemins des documents déjà modifiés, dont le brouillon est gardé. */
	skipped: string[];
};

const canonical = (body: string) => docToMarkdown(markdownToDoc(body));

/**
 * Brouillons à proposer à l'ouverture du projet. Ceux dont le texte est déjà
 * dans le fichier du document ne servent plus à rien et sont supprimés.
 */
export async function findRecoverableDrafts(): Promise<RecoverableDraft[]> {
	const drafts = await Promise.all(
		(await listDrafts()).map(async (draft) => {
			try {
				const file = await readDocument(draft.path);
				if (file && canonical(file.body) === canonical(draft.text)) {
					await window.api.projectFs.removeDraft(draft.id);
					return null;
				}
				return {
					...draft,
					title: documentTitle(draft.path, file?.meta),
					missing: file === null,
				};
			} catch (error) {
				// Dans le doute, l'utilisateur décide.
				console.error(error);
				return { ...draft, title: documentTitle(draft.path), missing: false };
			}
		}),
	);
	return drafts.filter((draft) => draft !== null);
}

/**
 * Remet les brouillons dans l'éditeur, comme modifications non enregistrées.
 * Un fichier qui a changé entre-temps donne un conflit. Un document déjà
 * modifié n'est pas remplacé : s'il a plusieurs brouillons, seul le plus
 * récent est repris, les autres seront proposés à la prochaine ouverture.
 */
export async function restoreDrafts(drafts: Draft[]): Promise<RestoreResult> {
	const result: RestoreResult = { failed: [], skipped: [] };
	await enqueue(async () => {
		for (const draft of drafts) {
			try {
				if (!(await restoreDraft(draft))) result.skipped.push(draft.path);
			} catch (error) {
				console.error(error);
				result.failed.push(draft.path);
			}
		}
	});
	await checkExternalChanges();
	return result;
}

/** Supprime les brouillons que l'utilisateur ne veut pas reprendre. */
export async function ignoreDrafts(drafts: Draft[]): Promise<void> {
	await Promise.all(
		drafts.map(({ id }) =>
			// Un échec le fera seulement proposer à nouveau.
			window.api.projectFs
				.removeDraft(id)
				.catch((error) => console.error(error)),
		),
	);
}

/** false si le document est déjà modifié : le brouillon reste sur le disque. */
async function restoreDraft(draft: Draft): Promise<boolean> {
	const { path, base, text } = draft;
	const file = await readDocument(path);
	// Recréé avec le texte de départ, pour que le document puisse s'ouvrir.
	if (!file) await window.api.projectFs.createFile(path, base);

	const { documents, setDocument } = useOpenDocumentsStore.getState();
	const current = documents[path];
	if (current && isUnsaved(current)) return false;

	const schema =
		current?.doc.type.schema ??
		getSchema(editorExtensions({ placeholder: "" }));
	const toNode = (body: string) => schema.nodeFromJSON(markdownToDoc(body));
	adoptDraft(draft);
	setDocument(path, {
		doc: toNode(text),
		saved: toNode(base),
		opened: current?.opened ?? toNode(file?.body ?? base),
	});
	return true;
}

/** null si le fichier n'existe pas. */
async function readDocument(path: string) {
	try {
		return parseMarkdown(await window.api.projectFs.readFile(path));
	} catch (error) {
		if (projectFsErrorCode(error) === "notFound") return null;
		throw error;
	}
}
