import { useCallback } from "react";

import { MissingEntryError } from "@shared/manuscript-operations";
import { projectFsErrorCode } from "@shared/project-fs-error";
import { useTranslation } from "react-i18next";
import { Toast } from "shanty-ui";

import { UnsavedTextError } from "@/routes/project/-hooks/document-files";
import { DocumentHeaderError } from "@/routes/project/-hooks/document-header";
import { FieldChangedError } from "@/routes/project/-hooks/document-metadata";
import {
	ManuscriptChangedError,
	ManuscriptFormatError,
} from "@/routes/project/-hooks/manuscript-files";
import {
	CategoryChangedError,
	CategoryConfigError,
} from "@/routes/project/-hooks/note-files";

/**
 * Attend une opération de structure et signale son échec. La fonction renvoie
 * le résultat de l'opération, ou null si elle a échoué.
 */
export function useRunStructure(): <T>(
	operation: Promise<T>,
) => Promise<T | null> {
	const { t } = useTranslation();
	const { add } = Toast.useToastManager();

	return useCallback(
		async (operation) => {
			try {
				return await operation;
			} catch (error) {
				console.error(error);
				let reason = t(`project.fsErrors.${projectFsErrorCode(error)}`);
				if (error instanceof ManuscriptFormatError) {
					reason = t("project.structure.errors.invalidManuscript");
				} else if (error instanceof DocumentHeaderError) {
					reason = t("project.structure.errors.invalidHeader");
				} else if (
					error instanceof MissingEntryError ||
					error instanceof ManuscriptChangedError
				) {
					reason = t("project.structure.errors.outdated");
				} else if (error instanceof FieldChangedError) {
					reason = t("project.metadata.changed");
				} else if (error instanceof CategoryConfigError) {
					reason = t("project.notes.errors.invalidConfig");
				} else if (error instanceof CategoryChangedError) {
					reason = t("project.notes.errors.changed");
				} else if (error instanceof UnsavedTextError) {
					reason = t("project.notes.errors.unsavedText");
				}
				add({
					type: "error",
					title: t("project.structure.errors.failed", { reason }),
				});
				return null;
			}
		},
		[t, add],
	);
}
