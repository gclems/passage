import { useEffect, useState } from "react";

import { useTranslation } from "react-i18next";
import { AlertDialog, Button, Toast } from "shanty-ui";

import {
	findRecoverableDrafts,
	ignoreDrafts,
	type RecoverableDraft,
	restoreDrafts,
} from "@/routes/project/-hooks/recovery";
import { useProjectTreeStore } from "@/stores/project-tree";

/**
 * Propose, à l'ouverture du projet, de reprendre les textes que la session
 * précédente n'a pas pu enregistrer.
 */
function RecoveryDialog() {
	const { t, i18n } = useTranslation();
	const { add } = Toast.useToastManager();
	const isProjectOpen = useProjectTreeStore((state) => state.tree !== null);
	const [drafts, setDrafts] = useState<RecoverableDraft[]>([]);

	useEffect(() => {
		if (!isProjectOpen) return;
		let cancelled = false;
		findRecoverableDrafts().then(
			(drafts) => {
				if (!cancelled) setDrafts(drafts);
			},
			(error) => console.error(error),
		);
		return () => {
			cancelled = true;
			setDrafts([]);
		};
	}, [isProjectOpen]);

	async function restore(): Promise<void> {
		setDrafts([]);
		const { failed, skipped } = await restoreDrafts(drafts);
		if (failed.length > 0) {
			add({
				type: "error",
				title: t("project.recovery.restoreFailed", {
					files: failed.join(", "),
				}),
			});
		}
		if (skipped.length > 0) {
			add({
				type: "warning",
				title: t("project.recovery.restoreSkipped", {
					files: [...new Set(skipped)].join(", "),
				}),
			});
		}
	}

	function ignore(): void {
		setDrafts([]);
		ignoreDrafts(drafts);
	}

	if (drafts.length === 0) return null;
	return (
		<AlertDialog
			open
			onOpenChange={(open) => {
				// Les brouillons restent sur le disque, jusqu'à la prochaine ouverture.
				if (!open) setDrafts([]);
			}}
		>
			<AlertDialog.Popup size="lg">
				<AlertDialog.Title>{t("project.recovery.title")}</AlertDialog.Title>
				<AlertDialog.Body>
					<p>{t("project.recovery.description")}</p>
					<ul className="mt-2 max-h-60 list-disc overflow-auto pl-6">
						{drafts.map(({ id, title, date, missing }) => (
							<li key={id}>
								{title}{" "}
								<span className="text-sm">
									{new Date(date).toLocaleString(i18n.language, {
										dateStyle: "medium",
										timeStyle: "short",
									})}{" "}
									{missing && t("project.recovery.missing")}
								</span>
							</li>
						))}
					</ul>
					<div className="mt-4 grid grid-cols-2 gap-4">
						<div className="flex flex-col gap-2">
							<Button variant="outlined" color="primary" onClick={restore}>
								{t("project.recovery.restore")}
							</Button>
							<p className="text-sm">{t("project.recovery.restoreHint")}</p>
						</div>
						<div className="flex flex-col gap-2">
							<Button variant="outlined" color="primary" onClick={ignore}>
								{t("project.recovery.ignore")}
							</Button>
							<p className="text-sm">{t("project.recovery.ignoreHint")}</p>
						</div>
					</div>
				</AlertDialog.Body>
				<AlertDialog.Footer>
					<AlertDialog.CloseButton>
						{t("project.recovery.later")}
					</AlertDialog.CloseButton>
				</AlertDialog.Footer>
			</AlertDialog.Popup>
		</AlertDialog>
	);
}

export { RecoveryDialog };
