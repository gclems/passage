import { useEffect, useState } from "react";

import { markdownToDoc, parseMarkdown } from "@shared/markdown";
import { EditorContent, useEditor } from "@tiptap/react";
import { useTranslation } from "react-i18next";
import { Button, cn, Dialog, Toast } from "shanty-ui";

import { editorExtensions } from "@/routes/project/-components/editor/extensions";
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
import { VersionComparison } from "@/routes/project/-components/versions/version-comparison";
import type {
	Version,
	VersionPages,
} from "@/routes/project/-components/versions/version-history";
import { restoreVersion } from "@/routes/project/-hooks/versions";
import { useTextSettingsStore } from "@/stores/text-settings";
import { useVersionsDialogStore } from "@/stores/versions-dialog";

type Section = Extract<
	Awaited<ReturnType<Window["api"]["versions"]["read"]>>,
	{ status: "done" }
>["sections"][number];
type VersionDocument = Section["documents"][number];

type Loaded<T> = { value: T } | { problem: Problem };

/** Textes d'une version, en lecture seule, et leur restauration. */
function VersionView({
	version,
	pages,
	onBack,
}: {
	version: Version;
	pages: VersionPages;
	onBack: () => void;
}) {
	const { t, i18n } = useTranslation();
	const [content, setContent] = useState<Loaded<Section[]> | null>(null);
	const [selected, setSelected] = useState<VersionDocument | null>(null);
	// Gardés d'un document à l'autre, pour en parcourir plusieurs.
	const [isComparing, setComparing] = useState(false);
	/** Autre version de la comparaison, null pour l'état actuel. */
	const [otherId, setOtherId] = useState<string | null>(null);
	/** Restauration à confirmer : un document, ou null pour le projet. */
	const [asked, setAsked] = useState<{
		document: VersionDocument | null;
	} | null>(null);

	useEffect(() => {
		let cancelled = false;
		window.api.versions.read(version.id).then(
			(result) => {
				if (cancelled) return;
				if (result.status === "error") {
					setContent({ problem: result });
					return;
				}
				setContent({ value: result.sections });
				setSelected(result.sections[0]?.documents[0] ?? null);
			},
			(error) => {
				console.error(error);
				if (!cancelled) setContent({ problem: { code: "unknown" } });
			},
		);
		return () => {
			cancelled = true;
		};
	}, [version.id]);

	if (asked) {
		return (
			<RestoreQuestion
				version={version}
				document={asked.document}
				onCancel={() => setAsked(null)}
			/>
		);
	}

	const sections = content && "value" in content ? content.value : null;
	return (
		<>
			<Dialog.Header title={version.title} />
			<Dialog.Body>
				<p className="mb-4">
					<time dateTime={version.date}>
						{formatDate(version.date, i18n.language)}
					</time>
				</p>
				{!content && (
					<p role="status">{t("project.versions.history.loading")}</p>
				)}
				{content && "problem" in content && (
					<ProblemMessage problem={content.problem} />
				)}
				{sections?.length === 0 && (
					<p>{t("project.versions.view.noDocument")}</p>
				)}
				{sections && sections.length > 0 && (
					<div className="grid h-[60vh] grid-cols-[16rem_1fr] gap-x-6">
						<nav
							aria-label={t("project.versions.view.documents")}
							className="space-y-4 overflow-auto pr-2"
						>
							{sections.map((section) => (
								<DocumentList
									key={`${section.kind}/${section.documents[0].path}`}
									section={section}
									selected={selected}
									onSelect={setSelected}
								/>
							))}
						</nav>
						{selected ? (
							<DocumentText
								key={selected.path}
								version={version}
								document={selected}
								isComparing={isComparing}
								onToggleComparison={() => setComparing(!isComparing)}
								comparison={
									<VersionComparison
										path={selected.path}
										version={version}
										pages={pages}
										otherId={otherId}
										onSelectOther={setOtherId}
									/>
								}
								onRestore={() => setAsked({ document: selected })}
							/>
						) : (
							<p>{t("project.versions.view.choose")}</p>
						)}
					</div>
				)}
			</Dialog.Body>
			<Dialog.Footer>
				<Button variant="ghost" onClick={onBack}>
					{t("project.versions.view.back")}
				</Button>
				{sections && (
					<Button
						variant="outlined"
						color="primary"
						onClick={() => setAsked({ document: null })}
					>
						{t("project.versions.view.restoreProject")}
					</Button>
				)}
			</Dialog.Footer>
		</>
	);
}

function DocumentList({
	section: { kind, title, documents },
	selected,
	onSelect,
}: {
	section: Section;
	selected: VersionDocument | null;
	onSelect: (document: VersionDocument) => void;
}) {
	const { t } = useTranslation();

	return (
		<section>
			<h3 className="wrap-anywhere mb-1 font-semibold">
				{t(`project.versions.view.sections.${kind}`, { title })}
			</h3>
			<ul>
				{documents.map((document) => {
					const isSelected = document.path === selected?.path;
					return (
						<li
							key={document.path}
							style={{ paddingLeft: `${Math.min(document.depth, 5)}rem` }}
						>
							<button
								type="button"
								aria-current={isSelected}
								className={cn(
									"wrap-anywhere w-full rounded px-2 py-1 text-left",
									"hover:bg-primary/10",
									isSelected && "bg-primary/20 font-semibold",
								)}
								onClick={() => onSelect(document)}
							>
								{document.title}
							</button>
						</li>
					);
				})}
			</ul>
		</section>
	);
}

/** key : un document différent recharge tout. */
function DocumentText({
	version,
	document,
	isComparing,
	onToggleComparison,
	comparison,
	onRestore,
}: {
	version: Version;
	document: VersionDocument;
	isComparing: boolean;
	onToggleComparison: () => void;
	/** Affichée à la place du texte pendant une comparaison. */
	comparison: React.ReactNode;
	onRestore: () => void;
}) {
	const { t } = useTranslation();
	const [text, setText] = useState<Loaded<string> | null>(null);

	useEffect(() => {
		let cancelled = false;
		window.api.versions.readText(version.id, document.path).then(
			(result) => {
				if (cancelled) return;
				setText(
					result.status === "error"
						? { problem: result }
						: result.content === null
							? { problem: { code: "versionNotFound" } }
							: { value: parseMarkdown(result.content).body },
				);
			},
			(error) => {
				console.error(error);
				if (!cancelled) setText({ problem: { code: "unknown" } });
			},
		);
		return () => {
			cancelled = true;
		};
	}, [version.id, document.path]);

	return (
		<section className="flex min-h-0 min-w-0 flex-col gap-y-3">
			<div className="flex items-center justify-between gap-x-4">
				<h3 className="wrap-anywhere font-semibold text-base">
					{document.title}{" "}
					<span className="font-normal text-xs">
						{t("project.versions.view.readOnly")}
					</span>
				</h3>
				<div className="flex shrink-0 gap-x-2">
					<Button
						variant="outlined"
						color="primary"
						onClick={onToggleComparison}
					>
						{isComparing
							? t("project.versions.view.read")
							: t("project.versions.view.compare")}
					</Button>
					<Button variant="outlined" color="primary" onClick={onRestore}>
						{t("project.versions.view.restoreDocument")}
					</Button>
				</div>
			</div>
			{isComparing ? (
				comparison
			) : (
				<div
					className={cn(
						"min-h-0 flex-1 overflow-auto",
						"border border-border",
						"bg-paper text-paper-foreground",
						"px-10 py-8",
					)}
				>
					{text && "problem" in text && (
						<ProblemMessage problem={text.problem} />
					)}
					{text &&
						"value" in text &&
						(text.value.trim() === "" ? (
							<p>{t("project.versions.view.emptyText")}</p>
						) : (
							<ReadOnlyText body={text.value} />
						))}
				</div>
			)}
		</section>
	);
}

/** Même rendu que l'éditeur, taille comprise, sans rien pouvoir y changer. */
function ReadOnlyText({ body }: { body: string }) {
	const language = useTextSettingsStore((state) => state.language);
	const editor = useEditor({
		extensions: editorExtensions({ placeholder: "" }),
		content: markdownToDoc(body),
		editable: false,
		editorProps: {
			attributes: {
				class:
					"select-text hyphens-auto font-editor text-[16px] leading-[1.7] outline-none",
			},
		},
	});

	return <EditorContent editor={editor} lang={language ?? undefined} />;
}

function RestoreQuestion({
	version,
	document,
	onCancel,
}: {
	version: Version;
	/** null : tout le projet. */
	document: VersionDocument | null;
	onCancel: () => void;
}) {
	const { t, i18n } = useTranslation();
	const { add } = Toast.useToastManager();
	const isBusy = useVersionsDialogStore((state) => state.isBusy);
	const [problem, setProblem] = useState<Problem | "unchanged" | null>(null);
	const [excluded, setExcluded] = useState<ExcludedDocument[]>([]);
	/** La fenêtre ne reste ouverte que pour dire ce qui n'est pas gardé. */
	const [isDone, setIsDone] = useState(false);
	const doneTitle = document
		? t("project.versions.restore.documentDone", { title: document.title })
		: t("project.versions.restore.projectDone");
	const values = {
		version: version.title,
		date: formatDate(version.date, i18n.language),
	};

	async function restore(): Promise<void> {
		const { setBusy, setView } = useVersionsDialogStore.getState();
		if (isBusy) return;
		setBusy(true);
		setProblem(null);
		setExcluded([]);
		try {
			const outcome = await restoreVersion({
				version: version.id,
				path: document?.path ?? null,
			});
			setBusy(false);
			if (outcome.status === "done") {
				if (!outcome.recorded) {
					add({
						type: "warning",
						title: t("project.versions.restore.notRecorded"),
					});
				}
				if (outcome.excluded.length > 0) {
					setExcluded(outcome.excluded);
					setIsDone(true);
					return;
				}
				add({ type: "success", title: doneTitle });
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
				<Dialog.Header title={doneTitle} />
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
			<Dialog.Header
				title={
					document
						? t("project.versions.restore.documentTitle", {
								title: document.title,
							})
						: t("project.versions.restore.projectTitle")
				}
			/>
			<Dialog.Body>
				<div className="space-y-4">
					<p>
						{document
							? t("project.versions.restore.documentDescription", values)
							: t("project.versions.restore.projectDescription", values)}
					</p>
					<p>{t("project.versions.restore.backup")}</p>
					{isBusy && (
						<p role="status">{t("project.versions.restore.running")}</p>
					)}
					{problem === "unchanged" ? (
						<p role="status">{t("project.versions.restore.unchanged")}</p>
					) : (
						problem && <ProblemMessage problem={problem} />
					)}
					<ExcludedNotice documents={excluded} />
				</div>
			</Dialog.Body>
			<Dialog.Footer>
				<Button variant="ghost" onClick={onCancel} disabled={isBusy}>
					{t("common.cancel")}
				</Button>
				<Button color="primary" onClick={restore} disabled={isBusy}>
					{t("project.versions.restore.confirm")}
				</Button>
			</Dialog.Footer>
		</>
	);
}

export { VersionView };
