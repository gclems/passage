import {
	useEffect,
	useEffectEvent,
	useId,
	useMemo,
	useRef,
	useState,
} from "react";

import { useTranslation } from "react-i18next";
import { Button, cn, Dialog, Radio, RadioGroup, Toast } from "shanty-ui";

import { isDialogOpen } from "@/hooks/is-dialog-open";
import {
	type Heading,
	paginate,
} from "@/routes/project/-components/preview/paginate";
import {
	headingId,
	PreviewPages,
	TITLE_ID,
} from "@/routes/project/-components/preview/preview-pages";
import type { ExportFormat } from "@/routes/project/-hooks/export-book";
import {
	type PreviewOutcome,
	previewBook,
} from "@/routes/project/-hooks/preview-book";
import type { Book } from "@/routes/project/-hooks/use-books";
import {
	type ExportTarget,
	useExportDialogStore,
} from "@/stores/export-dialog";
import { usePreviewStore } from "@/stores/preview";
import { useVersionsDialogStore } from "@/stores/versions-dialog";

const FORMATS: ExportFormat[] = ["docx", "epub"];

/** Ce que montre l'aperçu : un conflit le ferme. */
type Shown = Exclude<PreviewOutcome, { status: "conflict" }>;

/** Aperçu d'un tome tel qu'il serait exporté, sur toute la fenêtre. */
function PreviewDialog({
	books,
	activeBook,
}: {
	books: Book[];
	activeBook: Book | null;
}) {
	const { t } = useTranslation();
	const opened = usePreviewStore((state) => state.opened);
	const setOpened = usePreviewStore((state) => state.setOpened);
	/** Ce qu'il faut exporter une fois l'aperçu fermé. */
	const exported = useRef<ExportTarget>(null);
	/** true si une question sur un conflit prend la place de l'aperçu. */
	const isConflict = useRef(false);

	useEffect(() => {
		const { open, setOpened } = usePreviewStore.getState();
		const unsubscribe = window.api.onPreviewOpen(() => {
			// Derrière une autre fenêtre de dialogue, rien ne le montrerait.
			if (!isDialogOpen()) open();
		});
		return () => {
			unsubscribe();
			setOpened(false);
		};
	}, []);

	// À l'ouverture : finalFocus n'est lu qu'une fois la fermeture terminée.
	useEffect(() => {
		if (opened) isConflict.current = false;
	}, [opened]);

	return (
		<Dialog
			open={opened}
			onOpenChange={setOpened}
			onOpenChangeComplete={(open) => {
				if (open || !exported.current) return;
				useExportDialogStore.getState().open(exported.current);
				exported.current = null;
			}}
			disablePointerDismissal
		>
			<Dialog.Popup
				className={cn(
					"m-0 h-dvh w-dvw gap-0 rounded-none p-0",
					// L'en-tête a son propre bouton, avec un libellé.
					"**:data-[sub-slot=dialog-top-close-button]:hidden",
				)}
				finalFocus={() => {
					// La question a déjà le focus : il ne doit pas passer derrière elle.
					if (isConflict.current) return false;
					return document.querySelector<HTMLElement>(".tiptap") ?? true;
				}}
			>
				{activeBook ? (
					<PreviewContent
						books={books}
						initialBook={activeBook}
						onConflict={() => {
							isConflict.current = true;
							setOpened(false);
						}}
						onExport={(target) => {
							exported.current = target;
							setOpened(false);
						}}
					/>
				) : (
					<div className="space-y-4 p-6">
						<Dialog.Header title={t("project.preview.titleNoBook")} />
						<p>{t("project.preview.noBook")}</p>
						<Dialog.CloseButton>
							{t("project.preview.close")}
						</Dialog.CloseButton>
					</div>
				)}
			</Dialog.Popup>
		</Dialog>
	);
}

function PreviewContent({
	books,
	initialBook,
	onConflict,
	onExport,
}: {
	books: Book[];
	initialBook: Book;
	onConflict: () => void;
	onExport: (target: ExportTarget) => void;
}) {
	const { t } = useTranslation();
	const { add } = Toast.useToastManager();
	const bookFieldId = useId();
	const scroller = useRef<HTMLElement>(null);
	const [target, setTarget] = useState<ExportTarget>({
		book: initialBook.name,
		format: "docx",
	});
	/** null pendant la préparation. */
	const [outcome, setOutcome] = useState<Shown | null>(null);
	const { format } = target;
	const book = books.find(({ name }) => name === target.book) ?? initialBook;

	const onOutcome = useEffectEvent((outcome: PreviewOutcome) => {
		if (outcome.status === "conflict") {
			// ConflictDialog pose la question, par-dessus l'éditeur.
			add({ type: "warning", title: t("project.preview.conflict") });
			onConflict();
		} else {
			setOutcome(outcome);
		}
	});
	// Un nouvel objet à chaque demande, même pour réessayer.
	useEffect(() => {
		const controller = new AbortController();
		setOutcome(null);
		previewBook(target, controller.signal).then((outcome) => {
			if (outcome) onOutcome(outcome);
		});
		return () => controller.abort();
	}, [target]);

	const setPreviewed = usePreviewStore((state) => state.setTarget);
	useEffect(() => {
		setPreviewed(target);
		return () => setPreviewed(null);
	}, [target, setPreviewed]);

	// La fenêtre des versions, ouverte par-dessus, a pu en restaurer une.
	useEffect(
		() =>
			useVersionsDialogStore.subscribe(({ view }, previous) => {
				if (previous.view !== null && view === null) {
					setTarget((target) => ({ ...target }));
				}
			}),
		[],
	);

	const document = outcome?.status === "done" ? outcome.document : null;
	const preview = useMemo(
		() => (document ? paginate(document, format) : null),
		[document, format],
	);
	const missing = outcome?.status === "done" ? outcome.missing : [];

	// Les flèches et Page suivante font défiler le texte dès l'ouverture. Ensuite,
	// le focus reste au réglage que l'auteur vient de changer.
	useEffect(() => {
		if (!preview || !scroller.current) return;
		scroller.current.scrollTo(0, 0);
		if (window.document.activeElement?.contains(scroller.current)) {
			// Sans contour : l'auteur n'a pas navigué au clavier pour y arriver.
			scroller.current.focus({ focusVisible: false });
		}
	}, [preview]);

	return (
		<>
			<div className="flex flex-wrap items-center gap-x-6 gap-y-2 border-border border-b px-6 py-3">
				<Dialog.Header
					title={
						books.length > 1
							? t("project.preview.titleNoBook")
							: t("project.preview.title", { title: book.title })
					}
				/>
				{books.length > 1 && (
					<div className="flex items-center gap-x-2">
						<label htmlFor={bookFieldId}>{t("project.preview.book")}</label>
						<select
							id={bookFieldId}
							className="max-w-96 rounded-sm border border-input-border bg-input px-2 py-1.5 text-input-foreground"
							value={target.book}
							onChange={(event) =>
								setTarget({ ...target, book: event.target.value })
							}
						>
							{books.map(({ name, title }) => (
								<option key={name} value={name}>
									{title}
								</option>
							))}
						</select>
					</div>
				)}
				<RadioGroup
					aria-label={t("project.export.format")}
					className="flex-row gap-4"
					value={format}
					onValueChange={(value) =>
						setTarget({ ...target, format: value as ExportFormat })
					}
				>
					{FORMATS.map((value) => (
						<Radio
							key={value}
							value={value}
							label={t(`project.preview.formats.${value}`)}
						/>
					))}
				</RadioGroup>
				<div className="ml-auto flex items-center gap-x-2">
					<Button
						variant="outlined"
						color="primary"
						disabled={!preview}
						onClick={() => onExport(target)}
					>
						{t("project.export.action")}
					</Button>
					<Dialog.CloseButton>{t("project.preview.close")}</Dialog.CloseButton>
				</div>
			</div>
			<div className="flex min-h-0 flex-1">
				{preview && (
					<Outline title={preview.title} headings={preview.headings} />
				)}
				<section
					ref={scroller}
					// biome-ignore lint/a11y/noNoninteractiveTabindex: défile au clavier
					tabIndex={0}
					aria-label={t("project.preview.content")}
					aria-busy={outcome === null}
					className="min-w-0 flex-1 overflow-auto bg-background"
				>
					{missing.length > 0 && (
						<div role="status" className="mx-auto max-w-[560px] p-6 pb-0">
							<p>{t("project.preview.missing")}</p>
							<ul className="mt-2 max-h-40 list-disc overflow-auto pl-6">
								{missing.map(({ id, title }) => (
									<li key={id}>{title}</li>
								))}
							</ul>
						</div>
					)}
					{preview ? (
						<PreviewPages preview={preview} format={format} />
					) : (
						<PreviewStatus
							outcome={outcome}
							onRetry={() => setTarget({ ...target })}
						/>
					)}
				</section>
			</div>
			<p className="border-border border-t px-6 py-2 text-muted text-xs">
				{t(`project.preview.pagination.${format}`)}
			</p>
		</>
	);
}

/** Préparation en cours, ou ce qui empêche l'aperçu. */
function PreviewStatus({
	outcome,
	onRetry,
}: {
	outcome: Shown | null;
	onRetry: () => void;
}) {
	const { t } = useTranslation();

	if (outcome === null) {
		return (
			<p role="status" className="p-6 text-center">
				{t("project.preview.loading")}
			</p>
		);
	}
	if (outcome.status === "error" && outcome.code === "emptyBook") {
		return (
			<p role="status" className="p-6 text-center">
				{t("project.preview.emptyBook")}
			</p>
		);
	}
	if (outcome.status === "done") return null;
	return (
		<div className="mx-auto max-w-[560px] space-y-4 p-6">
			<div role="alert">
				{outcome.status === "error" ? (
					<p>{t(`project.export.errors.${outcome.code}`)}</p>
				) : (
					<>
						<p>{t("project.preview.saveFailed")}</p>
						<ul className="mt-2 list-disc pl-6">
							{outcome.files.map((file) => (
								<li key={file}>{file}</li>
							))}
						</ul>
					</>
				)}
			</div>
			<Button onClick={onRetry}>{t("project.preview.retry")}</Button>
		</div>
	);
}

/** Sommaire : le titre du tome, puis ceux de ses documents. */
function Outline({ title, headings }: { title: string; headings: Heading[] }) {
	const { t } = useTranslation();

	return (
		<nav
			aria-label={t("project.preview.outline")}
			className="w-64 shrink-0 overflow-auto border-border border-r p-4"
		>
			<h2 className="mb-2 font-semibold text-sm">
				{t("project.preview.outline")}
			</h2>
			<ul>
				<OutlineItem title={title} level={1} targetId={TITLE_ID} />
				{headings.map(({ id, level, title }) => (
					<OutlineItem
						key={id}
						title={title}
						level={level}
						targetId={headingId(id)}
					/>
				))}
			</ul>
		</nav>
	);
}

function OutlineItem({
	title,
	level,
	targetId,
}: {
	title: string;
	level: number;
	targetId: string;
}) {
	return (
		<li>
			<button
				type="button"
				className="w-full truncate rounded-sm px-2 py-1 text-left text-sm hover:bg-accent"
				style={{ paddingLeft: `${level * 12 - 4}px` }}
				title={title}
				onClick={() => showHeading(targetId)}
			>
				{title}
			</button>
		</li>
	);
}

/** Montre un titre, avec le haut de sa page s'il la commence, et y met le focus. */
function showHeading(id: string): void {
	const heading = document.getElementById(id);
	if (!heading) return;
	const page = heading.closest(".preview-page");
	const isPageStart = page
		?.querySelector(".preview-text > :first-child")
		?.contains(heading);
	(isPageStart ? page : heading)?.scrollIntoView();
	heading.focus({ preventScroll: true });
}

export { PreviewDialog };
