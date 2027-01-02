import { useEffect, useRef, useState } from "react";

import { useTranslation } from "react-i18next";
import { Button, Dialog, Radio, RadioGroup, Toast } from "shanty-ui";

import {
	type ExportFormat,
	type ExportOutcome,
	exportBook,
} from "@/routes/project/-hooks/export-book";
import type { Book } from "@/routes/project/-hooks/use-books";
import { useExportDialogStore } from "@/stores/export-dialog";
import { usePreviewStore } from "@/stores/preview";

const FORMATS: ExportFormat[] = ["docx", "epub"];

type Progress = Parameters<
	Parameters<Window["api"]["exporter"]["onProgress"]>[0]
>[0];

type Step =
	| { status: "options" }
	/** progress null : enregistrement, lecture ou choix de l'emplacement. */
	| { status: "running"; progress: Progress | null }
	| Exclude<ExportOutcome, { status: "conflict" | "cancelled" }>;

/** Export du tome affiché ou prévisualisé. */
function ExportDialog({
	books,
	activeBook,
}: {
	books: Book[];
	activeBook: Book | null;
}) {
	const { t } = useTranslation();
	const opened = useExportDialogStore((state) => state.opened);
	const setOpened = useExportDialogStore((state) => state.setOpened);
	const target = useExportDialogStore((state) => state.target);
	const book = books.find(({ name }) => name === target?.book) ?? activeBook;

	useEffect(() => {
		const { open, setOpened } = useExportDialogStore.getState();
		const unsubscribe = window.api.onExportOpen(() =>
			// Depuis l'aperçu, ce qu'il montre, comme son propre bouton.
			open(usePreviewStore.getState().target ?? undefined),
		);
		return () => {
			unsubscribe();
			setOpened(false);
		};
	}, []);

	return (
		// Un clic à côté n'arrête pas un téléchargement.
		<Dialog open={opened} onOpenChange={setOpened} disablePointerDismissal>
			<Dialog.Popup size="lg">
				{book ? (
					<ExportSteps
						key={book.name}
						book={book}
						initialFormat={target?.format ?? "docx"}
						onClose={() => setOpened(false)}
					/>
				) : (
					<>
						<Dialog.Header title={t("project.export.titleNoBook")} />
						<Dialog.Body>
							<p>{t("project.export.noBook")}</p>
						</Dialog.Body>
						<Dialog.Footer>
							<Dialog.CloseButton>
								{t("project.export.close")}
							</Dialog.CloseButton>
						</Dialog.Footer>
					</>
				)}
			</Dialog.Popup>
		</Dialog>
	);
}

/** Contenu de la fenêtre. La fermer arrête l'export en cours. */
function ExportSteps({
	book,
	initialFormat,
	onClose,
}: {
	book: Book;
	initialFormat: ExportFormat;
	onClose: () => void;
}) {
	const { t } = useTranslation();
	const { add } = Toast.useToastManager();
	const [format, setFormat] = useState<ExportFormat>(initialFormat);
	const [step, setStep] = useState<Step>({ status: "options" });
	/** Ce que l'auteur a accepté, gardé d'un essai à l'autre. */
	const [acceptedMissing, setAcceptedMissing] = useState<string[]>([]);
	/** Essai en cours : le résultat d'un essai arrêté est ignoré. */
	const attempt = useRef<AbortController>(null);

	useEffect(() => {
		const unsubscribe = window.api.exporter.onProgress((progress) =>
			setStep((step) =>
				step.status === "running" ? { status: "running", progress } : step,
			),
		);
		return () => {
			unsubscribe();
			attempt.current?.abort();
			window.api.exporter.cancel();
		};
	}, []);

	async function run({
		accepted = acceptedMissing,
		allowDownload = false,
	} = {}): Promise<void> {
		const controller = new AbortController();
		attempt.current = controller;
		setAcceptedMissing(accepted);
		setStep({ status: "running", progress: null });
		let outcome: ExportOutcome;
		try {
			outcome = await exportBook(
				{
					book: book.name,
					format,
					acceptedMissing: accepted,
					allowDownload,
				},
				controller.signal,
			);
		} catch (error) {
			console.error(error);
			outcome = { status: "error", code: "unknown" };
		}
		if (controller.signal.aborted) return;
		if (outcome.status === "conflict") {
			add({ type: "warning", title: t("project.export.conflict") });
			onClose();
		} else if (outcome.status === "cancelled") {
			setStep({ status: "options" });
		} else {
			setStep(outcome);
		}
	}

	function stop(): void {
		attempt.current?.abort();
		window.api.exporter.cancel();
		setStep({ status: "options" });
	}

	return (
		<>
			<Dialog.Header title={t("project.export.title", { title: book.title })} />
			<Dialog.Body>
				{step.status === "options" && (
					<FormatField format={format} onChange={setFormat} />
				)}
				{step.status === "running" && <ProgressInfo progress={step.progress} />}
				{step.status === "missingDocuments" && (
					<>
						<p>{t("project.export.missing.description")}</p>
						<ul className="mt-2 max-h-60 list-disc overflow-auto pl-6">
							{step.documents.map(({ id, title }) => (
								<li key={id}>{title}</li>
							))}
						</ul>
					</>
				)}
				{step.status === "pandocRequired" && (
					<div className="space-y-2">
						<p>{t("project.export.pandoc.description")}</p>
						<p>
							{t("project.export.pandoc.source", {
								version: step.version,
								size: toMegabytes(step.size),
							})}
						</p>
					</div>
				)}
				{step.status === "saveFailed" && (
					<div role="alert">
						<p>{t("project.export.saveFailed")}</p>
						<ul className="mt-2 max-h-60 list-disc overflow-auto pl-6">
							{step.files.map((file) => (
								<li key={file}>{file}</li>
							))}
						</ul>
					</div>
				)}
				{step.status === "error" && (
					<p role="alert">{t(`project.export.errors.${step.code}`)}</p>
				)}
				{step.status === "done" && (
					<p role="status" className="wrap-anywhere">
						{t("project.export.done", { name: step.name })}
					</p>
				)}
			</Dialog.Body>
			<Dialog.Footer>
				{step.status === "running" ? (
					<Button onClick={stop}>{t("project.export.stop")}</Button>
				) : (
					<Dialog.CloseButton>
						{step.status === "done"
							? t("project.export.close")
							: t("common.cancel")}
					</Dialog.CloseButton>
				)}
				{step.status === "options" && (
					<Button color="primary" onClick={() => run()}>
						{t("project.export.submit")}
					</Button>
				)}
				{step.status === "missingDocuments" && (
					<Button
						color="primary"
						onClick={() =>
							run({ accepted: step.documents.map(({ id }) => id) })
						}
					>
						{t("project.export.missing.confirm")}
					</Button>
				)}
				{step.status === "pandocRequired" && (
					<Button color="primary" onClick={() => run({ allowDownload: true })}>
						{t("project.export.pandoc.confirm")}
					</Button>
				)}
				{(step.status === "error" || step.status === "saveFailed") && (
					<Button color="primary" onClick={() => run()}>
						{t("project.export.retry")}
					</Button>
				)}
				{step.status === "done" && (
					<Button
						color="primary"
						onClick={() => window.api.exporter.showInFolder()}
					>
						{t("project.export.showInFolder")}
					</Button>
				)}
			</Dialog.Footer>
		</>
	);
}

function FormatField({
	format,
	onChange,
}: {
	format: ExportFormat;
	onChange: (format: ExportFormat) => void;
}) {
	const { t } = useTranslation();

	return (
		<div className="space-y-4">
			<RadioGroup
				aria-label={t("project.export.format")}
				className="gap-4"
				value={format}
				onValueChange={(value) => onChange(value as ExportFormat)}
			>
				{FORMATS.map((value) => (
					<div key={value}>
						<Radio
							value={value}
							label={t(`project.export.formats.${value}`)}
							className="font-medium text-[14px]"
						/>
						<p className="pl-6 text-xs">
							{t(`project.export.formatHints.${value}`)}
						</p>
					</div>
				))}
			</RadioGroup>
			<p className="text-sm">{t("project.export.scope")}</p>
		</div>
	);
}

function ProgressInfo({ progress }: { progress: Progress | null }) {
	const { t } = useTranslation();

	if (progress?.step !== "download") {
		return (
			<p role="status">
				{t(`project.export.progress.${progress?.step ?? "waiting"}`)}
			</p>
		);
	}
	const label = t("project.export.progress.download", {
		received: toMegabytes(progress.received),
		total: toMegabytes(progress.total),
	});
	return (
		<div className="space-y-2">
			<p>{label}</p>
			<progress
				aria-label={label}
				className="w-full accent-primary"
				value={progress.received}
				max={progress.total}
			/>
		</div>
	);
}

function toMegabytes(bytes: number): number {
	return Math.round(bytes / 1_000_000);
}

export { ExportDialog };
