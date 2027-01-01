import { runOperation } from "@/routes/project/-hooks/document-files";
import { commitLabelInput } from "@/routes/project/-hooks/document-metadata";
import {
	closeRemovedDocuments,
	reloadDocuments,
	saveDocumentsInQueue,
} from "@/routes/project/-hooks/save-documents";
import { useActiveDocumentStore } from "@/stores/active-document";
import { useOpenDocumentsStore } from "@/stores/open-documents";

type VersionsApi = Window["api"]["versions"];
export type RestoreRequest = Parameters<VersionsApi["restore"]>[0];

/** Ce qui empêche de garder l'état actuel : rien n'est alors créé ni restauré. */
type Blocked =
	/** Textes changés aussi hors de Passage : ConflictDialog pose la question. */
	| { status: "conflict" }
	/** files : chemins des documents qui n'ont pas pu être enregistrés. */
	| { status: "saveFailed"; files: string[] };

export type CreateOutcome =
	| Awaited<ReturnType<VersionsApi["create"]>>
	| Blocked;

export type RestoreOutcome =
	| Awaited<ReturnType<VersionsApi["restore"]>>
	| Blocked;

/** Enregistre tout ce qui est en attente. null si tout l'a été. */
async function savePending(): Promise<Blocked | null> {
	const { failed, conflicts, summaries } = await saveDocumentsInQueue();
	if (conflicts.length > 0) return { status: "conflict" };
	const files = [...new Set([...failed, ...summaries.map(({ path }) => path)])];
	return files.length > 0 ? { status: "saveFailed", files } : null;
}

/** L'étiquette en cours de saisie, ajoutée avant d'entrer dans la file. */
async function commitLabel(): Promise<Blocked | null> {
	const { labelInput } = useOpenDocumentsStore.getState();
	try {
		await commitLabelInput();
		return null;
	} catch (error) {
		console.error(error);
		return { status: "saveFailed", files: labelInput ? [labelInput.path] : [] };
	}
}

/**
 * Enregistre les textes modifiés, puis garde l'état du projet dans une version.
 * Dans la file : aucun enregistrement n'a lieu entre les deux.
 */
export async function createVersion(title: string): Promise<CreateOutcome> {
	return (
		(await commitLabel()) ??
		runOperation(async (checkOpen) => {
			const blocked = await savePending();
			if (blocked) return blocked;
			checkOpen();
			return window.api.versions.create(title);
		})
	);
}

/**
 * Remet un document, ou tout le projet, dans l'état d'une version, puis met
 * l'éditeur à jour avant toute autre opération : ce changement-là n'est pas
 * « hors de Passage ».
 */
export async function restoreVersion(
	request: RestoreRequest,
): Promise<RestoreOutcome> {
	return (
		(await commitLabel()) ??
		runOperation(async (checkOpen) => {
			const blocked = await savePending();
			if (blocked) return blocked;
			checkOpen();
			const result = await window.api.versions.restore(request);
			checkOpen();
			if (result.status === "unchanged") return result;
			await closeRemovedDocuments(result.deleted ?? []);
			await reloadDocuments();
			if (result.status === "done" && request.path !== null) {
				useActiveDocumentStore.getState().setActiveDocument(request.path);
			}
			return result;
		})
	);
}
