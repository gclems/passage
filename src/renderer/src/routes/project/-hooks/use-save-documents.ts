import { useCallback } from "react";

import { useTranslation } from "react-i18next";
import { Toast } from "shanty-ui";

import { saveDocuments } from "@/routes/project/-hooks/save-documents";

/**
 * Enregistre tous les documents modifiés et signale les échecs. La fonction
 * renvoie true si tout a été enregistré.
 */
export function useSaveDocuments(): () => Promise<boolean> {
	const { t } = useTranslation();
	const { add } = Toast.useToastManager();

	return useCallback(async () => {
		const failed = await saveDocuments();
		if (failed.length === 0) return true;
		add({
			type: "error",
			title: t("project.editor.saveFailed", { files: failed.join(", ") }),
		});
		return false;
	}, [t, add]);
}
