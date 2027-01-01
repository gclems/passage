import { useCallback } from "react";

import { documentTitle, parseMarkdown } from "@shared/markdown";
import { useTranslation } from "react-i18next";
import { Toast } from "shanty-ui";

import { commitLabelInput } from "@/routes/project/-hooks/document-metadata";
import {
	autoSaveDocuments,
	saveDocuments,
} from "@/routes/project/-hooks/save-documents";

/**
 * Enregistre tous les documents modifiés et signale les échecs. La fonction
 * renvoie true si tout a été enregistré. auto : sans demande de l'utilisateur,
 * un échec qui dure n'est alors signalé qu'une fois.
 */
export function useSaveDocuments({
	auto = false,
}: {
	auto?: boolean;
} = {}): () => Promise<boolean> {
	const { t } = useTranslation();
	const { add } = Toast.useToastManager();

	return useCallback(async () => {
		// L'étiquette en cours de saisie attend, elle, la fin de la saisie.
		const isLabelSaved =
			auto ||
			(await commitLabelInput().then(
				() => true,
				(error) => {
					console.error(error);
					return false;
				},
			));
		if (!isLabelSaved) {
			add({ type: "error", title: t("project.metadata.labelFailed") });
		}
		const { failed, newlyFailed, conflicts, summaries } = await (auto
			? autoSaveDocuments()
			: saveDocuments());
		const reported = auto ? newlyFailed : failed;
		if (reported.length > 0) {
			add({
				type: "error",
				title: t("project.editor.saveFailed", { files: reported.join(", ") }),
			});
		}
		for (const { path, reason, isNew } of summaries) {
			if (auto && !isNew) continue;
			add({
				type: "error",
				title: t(`project.metadata.summaryProblems.${reason}`, {
					title: await readTitle(path),
				}),
			});
		}
		// Les conflits ouvrent leur propre dialogue (ConflictDialog).
		return (
			isLabelSaved &&
			failed.length === 0 &&
			conflicts.length === 0 &&
			summaries.length === 0
		);
	}, [t, add, auto]);
}

/** Titre d'un document, relu sur le disque. */
export async function readTitle(path: string): Promise<string> {
	try {
		const content = await window.api.projectFs.readFile(path);
		return documentTitle(path, parseMarkdown(content).meta);
	} catch {
		return documentTitle(path);
	}
}
