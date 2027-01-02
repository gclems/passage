import { useCallback, useRef, useState } from "react";

import { compareBodies } from "@shared/compare-documents";
import { docToMarkdown, documentTitle, parseMarkdown } from "@shared/markdown";
import { useTranslation } from "react-i18next";
import { AlertDialog, Button, Toast } from "shanty-ui";

import { useAsyncValue } from "@/hooks/use-async-value";
import { TextComparison } from "@/routes/project/-components/compare/text-comparison";
import {
	isConflictUnchanged,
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
	const body = useOpenDocumentsStore((state) => state.conflicts[path]?.body);
	/** Texte du fichier que l'auteur a sous les yeux, null s'il ne compare pas. */
	const [compared, setCompared] = useState<string | null>(null);
	// Aucun choix possible tant que l'auteur n'a pas vu le nouveau texte.
	const isOutdated = compared !== null && compared !== body;

	// Une ref : un état React arriverait trop tard pour un double-clic.
	const isChoosing = useRef(false);

	/** Le choix s'applique à ce qui a été comparé, ou pas du tout. */
	async function choose(apply: () => Promise<void> | void): Promise<void> {
		if (isChoosing.current) return;
		isChoosing.current = true;
		try {
			if (compared === null || (await isConflictUnchanged(path, compared))) {
				await apply();
			} else if (!useOpenDocumentsStore.getState().conflicts[path]) {
				add({ type: "warning", title: t("project.conflict.settled") });
			}
		} finally {
			isChoosing.current = false;
		}
	}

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
			<AlertDialog.Popup size={compared === null ? "lg" : "xl"}>
				<AlertDialog.Title>
					{t("project.conflict.title", { title })}
				</AlertDialog.Title>
				<AlertDialog.Body>
					<p>{t("project.conflict.description")}</p>
					{compared !== null && (
						<ConflictComparison path={path} body={compared} />
					)}
					{isOutdated && (
						<div role="alert" className="mt-4 flex items-center gap-x-4">
							<p className="text-destructive">
								{t("project.conflict.outdated")}
							</p>
							<Button
								variant="outlined"
								color="primary"
								className="shrink-0"
								onClick={() => setCompared(body ?? null)}
							>
								{t("project.conflict.refresh")}
							</Button>
						</div>
					)}
					<div className="mt-4 grid grid-cols-2 gap-4">
						<div className="flex flex-col gap-2">
							<Button
								variant="outlined"
								color="primary"
								disabled={isOutdated}
								onClick={() => choose(() => takeDiskVersion(path))}
							>
								{t("project.conflict.take")}
							</Button>
							<p className="text-sm">{t("project.conflict.takeHint")}</p>
						</div>
						<div className="flex flex-col gap-2">
							<Button
								variant="outlined"
								color="primary"
								disabled={isOutdated}
								onClick={() => choose(keep)}
							>
								{t("project.conflict.keep")}
							</Button>
							<p className="text-sm">{t("project.conflict.keepHint")}</p>
						</div>
					</div>
				</AlertDialog.Body>
				<AlertDialog.Footer>
					<Button
						variant="ghost"
						onClick={() =>
							setCompared(compared === null ? (body ?? null) : null)
						}
					>
						{compared === null
							? t("project.conflict.compare")
							: t("project.conflict.hideComparison")}
					</Button>
					<AlertDialog.CloseButton>
						{t("project.conflict.later")}
					</AlertDialog.CloseButton>
				</AlertDialog.Footer>
			</AlertDialog.Popup>
		</AlertDialog>
	);
}

/** Du texte du fichier à celui de l'éditeur. Ne choisit et n'écrit rien. */
function ConflictComparison({ path, body }: { path: string; body: string }) {
	const { t } = useTranslation();
	const doc = useOpenDocumentsStore((state) => state.documents[path]?.doc);
	const compare = useCallback(
		() => compareBodies(body, doc ? docToMarkdown(doc.toJSON()) : ""),
		[body, doc],
	);
	return (
		<div className="mt-4 flex h-[50vh] flex-col">
			<TextComparison
				compare={compare}
				names={{
					removed: t("project.conflict.onDisk"),
					added: t("project.conflict.inEditor"),
				}}
			/>
		</div>
	);
}

export { ConflictDialog };
