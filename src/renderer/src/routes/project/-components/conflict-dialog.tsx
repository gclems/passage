import { useCallback } from "react";

import { documentTitle, parseMarkdown } from "@shared/markdown";
import { useTranslation } from "react-i18next";
import { AlertDialog, Button, Toast } from "shanty-ui";

import { useAsyncValue } from "@/hooks/use-async-value";
import {
	keepEditorVersion,
	postponeConflict,
	takeDiskVersion,
} from "@/routes/project/-hooks/save-documents";
import { useOpenDocumentsStore } from "@/stores/open-documents";

/**
 * Demande quelle version garder quand un document modifié dans l'éditeur a
 * aussi changé sur le disque. Un document à la fois.
 */
function ConflictDialog() {
	const path = useOpenDocumentsStore(
		({ conflicts }) =>
			Object.keys(conflicts).find((path) => !conflicts[path].postponed) ?? null,
	);

	if (path === null) return null;
	return <ConflictQuestion key={path} path={path} />;
}

function ConflictQuestion({ path }: { path: string }) {
	const { t } = useTranslation();
	const { add } = Toast.useToastManager();

	const loadTitle = useCallback(
		() =>
			window.api.projectFs
				.readFile(path)
				.then((content) => documentTitle(path, parseMarkdown(content).meta)),
		[path],
	);
	const title = useAsyncValue(loadTitle, documentTitle(path));

	async function keep(): Promise<void> {
		const { failed } = await keepEditorVersion(path);
		if (failed.length === 0) return;
		add({
			type: "error",
			title: t("project.editor.saveFailed", { files: failed.join(", ") }),
		});
	}

	return (
		<AlertDialog
			open
			onOpenChange={(open) => {
				if (!open) postponeConflict(path);
			}}
		>
			<AlertDialog.Popup size="lg">
				<AlertDialog.Title>
					{t("project.conflict.title", { title })}
				</AlertDialog.Title>
				<AlertDialog.Body>
					<p>{t("project.conflict.description")}</p>
					<div className="mt-4 grid grid-cols-2 gap-4">
						<div className="flex flex-col gap-2">
							<Button
								variant="outlined"
								color="primary"
								onClick={() => takeDiskVersion(path)}
							>
								{t("project.conflict.take")}
							</Button>
							<p className="text-sm">{t("project.conflict.takeHint")}</p>
						</div>
						<div className="flex flex-col gap-2">
							<Button variant="outlined" color="primary" onClick={keep}>
								{t("project.conflict.keep")}
							</Button>
							<p className="text-sm">{t("project.conflict.keepHint")}</p>
						</div>
					</div>
				</AlertDialog.Body>
				<AlertDialog.Footer>
					<AlertDialog.CloseButton>
						{t("project.conflict.later")}
					</AlertDialog.CloseButton>
				</AlertDialog.Footer>
			</AlertDialog.Popup>
		</AlertDialog>
	);
}

export { ConflictDialog };
