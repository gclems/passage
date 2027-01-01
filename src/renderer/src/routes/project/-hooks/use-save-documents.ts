import { useCallback } from "react";

import { useTranslation } from "react-i18next";
import { Toast } from "shanty-ui";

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
		const { failed, newlyFailed, conflicts } = await (auto
			? autoSaveDocuments()
			: saveDocuments());
		const reported = auto ? newlyFailed : failed;
		if (reported.length > 0) {
			add({
				type: "error",
				title: t("project.editor.saveFailed", { files: reported.join(", ") }),
			});
		}
		// Les conflits ouvrent leur propre dialogue (ConflictDialog).
		return failed.length === 0 && conflicts.length === 0;
	}, [t, add, auto]);
}
