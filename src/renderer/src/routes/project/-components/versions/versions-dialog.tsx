import { useEffect, useState } from "react";

import { useTranslation } from "react-i18next";
import { Button, Dialog, Input, Label, Toast } from "shanty-ui";

import {
	type ExcludedDocument,
	ExcludedNotice,
} from "@/routes/project/-components/versions/excluded-notice";
import { formatDate } from "@/routes/project/-components/versions/format-date";
import {
	type Problem,
	ProblemMessage,
	toProblem,
} from "@/routes/project/-components/versions/problem";
import { VersionHistory } from "@/routes/project/-components/versions/version-history";
import { createVersion } from "@/routes/project/-hooks/versions";
import { useVersionsDialogStore } from "@/stores/versions-dialog";

/** Création, lecture et restauration des versions du projet. */
function VersionsDialog() {
	const view = useVersionsDialogStore((state) => state.view);
	const setView = useVersionsDialogStore((state) => state.setView);

	useEffect(() => {
		const { setView } = useVersionsDialogStore.getState();
		const unsubscribe = window.api.versions.onOpen(setView);
		return () => {
			unsubscribe();
			useVersionsDialogStore.setState({ view: null, isBusy: false });
		};
	}, []);

	return (
		// Un clic à côté ne ferme pas une lecture en cours.
		<Dialog
			open={view !== null}
			onOpenChange={(open) => {
				if (!open) setView(null);
			}}
			disablePointerDismissal
		>
			<Dialog.Popup size={view === "history" ? "xl" : "md"}>
				{view === "create" && <CreateVersion />}
				{view === "history" && <VersionHistory />}
			</Dialog.Popup>
		</Dialog>
	);
}

function CreateVersion() {
	const { t, i18n } = useTranslation();
	const { add } = Toast.useToastManager();
	const isBusy = useVersionsDialogStore((state) => state.isBusy);
	const [title, setTitle] = useState("");
	const [defaultTitle] = useState(() =>
		t("project.versions.defaultTitle", {
			date: formatDate(new Date(), i18n.language),
		}),
	);
	const [problem, setProblem] = useState<Problem | "unchanged" | null>(null);
	const [excluded, setExcluded] = useState<ExcludedDocument[]>([]);
	/** La fenêtre ne reste ouverte que pour dire ce qui n'est pas gardé. */
	const [isDone, setIsDone] = useState(false);

	async function create(): Promise<void> {
		const { setBusy, setView } = useVersionsDialogStore.getState();
		if (isBusy) return;
		setBusy(true);
		setProblem(null);
		setExcluded([]);
		try {
			const outcome = await createVersion(title.trim() || defaultTitle);
			setBusy(false);
			if (outcome.status === "done") {
				if (outcome.excluded.length > 0) {
					setExcluded(outcome.excluded);
					setIsDone(true);
					return;
				}
				add({ type: "success", title: t("project.versions.create.done") });
				setView(null);
			} else if (outcome.status === "conflict") {
				// ConflictDialog pose la question, par-dessus l'éditeur.
				add({ type: "warning", title: t("project.versions.conflict") });
				setView(null);
			} else if (outcome.status === "unchanged") {
				setProblem("unchanged");
				setExcluded(outcome.excluded);
			} else {
				setProblem(await toProblem(outcome));
			}
		} catch (error) {
			console.error(error);
			setProblem({ code: "unknown" });
		} finally {
			setBusy(false);
		}
	}

	if (isDone) {
		return (
			<>
				<Dialog.Header title={t("project.versions.create.done")} />
				<Dialog.Body>
					<ExcludedNotice documents={excluded} />
				</Dialog.Body>
				<Dialog.Footer>
					<Dialog.CloseButton>{t("project.versions.close")}</Dialog.CloseButton>
				</Dialog.Footer>
			</>
		);
	}

	return (
		<>
			<Dialog.Header title={t("project.versions.create.title")} />
			<Dialog.Body>
				<form
					id="create-version"
					className="space-y-4"
					onSubmit={(event) => {
						event.preventDefault();
						create();
					}}
				>
					<p>{t("project.versions.create.description")}</p>
					<div className="space-y-1">
						<Label htmlFor="version-title">
							{t("project.versions.create.name")}
						</Label>
						<Input
							id="version-title"
							autoFocus
							autoComplete="off"
							maxLength={200}
							placeholder={defaultTitle}
							value={title}
							onChange={(event) => setTitle(event.target.value)}
						/>
					</div>
					{isBusy && (
						<p role="status">{t("project.versions.create.running")}</p>
					)}
					{problem === "unchanged" ? (
						<p role="status">{t("project.versions.create.unchanged")}</p>
					) : (
						problem && <ProblemMessage problem={problem} />
					)}
					<ExcludedNotice documents={excluded} />
				</form>
			</Dialog.Body>
			<Dialog.Footer>
				<Dialog.CloseButton disabled={isBusy}>
					{t("common.cancel")}
				</Dialog.CloseButton>
				<Button
					type="submit"
					form="create-version"
					color="primary"
					disabled={isBusy}
				>
					{t("project.versions.create.submit")}
				</Button>
			</Dialog.Footer>
		</>
	);
}

export { VersionsDialog };
