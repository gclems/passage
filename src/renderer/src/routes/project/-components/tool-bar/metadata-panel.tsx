import { useEffect, useEffectEvent, useId, useRef } from "react";

import { Cancel01Icon } from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";
import {
	DOCUMENT_TYPES,
	type DocumentFields,
	hasLabel,
	type TextField,
} from "@shared/document-fields";
import { documentTitle } from "@shared/markdown";
import { BOOKS_DIRECTORY } from "@shared/project";
import { DEFAULT_STATUSES } from "@shared/project-config";
import { useTranslation } from "react-i18next";
import { Button, cn } from "shanty-ui";

import {
	changeField,
	commitLabelInput,
	keepTypedSummary,
	leaveSummary,
	removeLabel,
	takeDiskSummary,
	typeSummary,
} from "@/routes/project/-hooks/document-metadata";
import { findPovNote, povCategories } from "@/routes/project/-hooks/pov-notes";
import { type Book, flattenNodes } from "@/routes/project/-hooks/use-books";
import { useDocumentFields } from "@/routes/project/-hooks/use-document-fields";
import type { NoteCategory } from "@/routes/project/-hooks/use-notes";
import { useProject } from "@/routes/project/-hooks/use-project";
import { useRunStructure } from "@/routes/project/-hooks/use-run-structure";
import { useSaveDocuments } from "@/routes/project/-hooks/use-save-documents";
import { useActiveDocumentStore } from "@/stores/active-document";
import { useOpenDocumentsStore } from "@/stores/open-documents";
import { useTextSettingsStore } from "@/stores/text-settings";

const FIELD =
	"w-full rounded-sm border border-input-border bg-input px-2 py-1.5 text-input-foreground text-sm outline-transparent focus:outline-2 focus:-outline-offset-1 focus:outline-primary";

const NO_FIELDS: DocumentFields = {
	type: "",
	status: "",
	pov: "",
	summary: "",
	labels: [],
	unreadable: [],
};

/** Métadonnées du document affiché, s'il est dans un tome. */
function MetadataPanel({
	books,
	noteCategories,
}: {
	books: Book[];
	noteCategories: NoteCategory[];
}) {
	const path = useActiveDocumentStore((state) => state.activeDocument);
	const documents = books.flatMap(({ nodes, trash, unclassified }) => [
		...flattenNodes([...nodes, ...trash]),
		...unclassified,
	]);

	// Une note n'a aucun de ces champs.
	if (!path?.startsWith(`${BOOKS_DIRECTORY}/`)) return null;
	return (
		<DocumentMetadata
			key={path}
			path={path}
			title={
				documents.find(({ filePath }) => filePath === path)?.title ??
				documentTitle(path)
			}
			projectLabels={documents.flatMap(({ labels }) => labels)}
			noteCategories={noteCategories}
		/>
	);
}

function DocumentMetadata({
	path,
	title,
	projectLabels,
	noteCategories,
}: {
	path: string;
	title: string;
	projectLabels: string[];
	noteCategories: NoteCategory[];
}) {
	const { t } = useTranslation();
	const id = useId();
	const run = useRunStructure();
	const statuses = useProject()?.statuses ?? DEFAULT_STATUSES;
	const read = useDocumentFields(path);

	if (read === undefined) return null;
	const fields = read ?? NO_FIELDS;
	const isLocked = (field: TextField | "labels") =>
		read === null || fields.unreadable.includes(field);
	const change = (field: "type" | "status" | "pov") => (value: string) =>
		run(changeField(path, field, value, fields[field]));

	const statusLabel = (status: string) => {
		const known = DEFAULT_STATUSES.find((name) => name === status);
		return known ? t(`project.metadata.statuses.${known}`) : status;
	};
	const isKnownType = DOCUMENT_TYPES.some((type) => type === fields.type);
	const categories = povCategories(noteCategories);
	const isListed = categories.some(({ notes }) =>
		notes.some(({ reference }) => reference === fields.pov),
	);
	const povNote = findPovNote(noteCategories, fields.pov);

	return (
		<section aria-labelledby={id} className="space-y-3 text-xs">
			<h2 id={id} className="wrap-anywhere font-semibold text-sm">
				{t("project.metadata.title", { title })}
			</h2>
			{read === null && (
				<p role="alert" className="text-destructive">
					{t("project.metadata.invalidHeader")}
				</p>
			)}
			<SelectField
				label={t("project.metadata.type")}
				value={fields.type}
				isLocked={isLocked("type")}
				isUnreadable={fields.unreadable.includes("type")}
				onChange={change("type")}
			>
				{read && fields.type === "" && (
					<option value="">{t("project.metadata.noType")}</option>
				)}
				{fields.type !== "" && !isKnownType && (
					<option value={fields.type}>
						{t("project.metadata.unknownType", { type: fields.type })}
					</option>
				)}
				{read &&
					DOCUMENT_TYPES.map((type) => (
						<option key={type} value={type}>
							{t(`project.structure.types.${type}`)}
						</option>
					))}
			</SelectField>
			<SelectField
				label={t("project.metadata.status")}
				value={fields.status}
				isLocked={isLocked("status")}
				isUnreadable={fields.unreadable.includes("status")}
				onChange={change("status")}
			>
				{read && <option value="">{t("project.metadata.none")}</option>}
				{[...new Set([...statuses, fields.status])]
					.filter((status) => status !== "")
					.map((status) => (
						<option key={status} value={status}>
							{statusLabel(status)}
						</option>
					))}
			</SelectField>
			<SelectField
				label={t("project.metadata.pov")}
				value={fields.pov}
				isLocked={isLocked("pov")}
				isUnreadable={fields.unreadable.includes("pov")}
				warning={
					fields.pov !== "" && !povNote
						? t("project.metadata.povNotFound")
						: undefined
				}
				onChange={change("pov")}
			>
				{read && <option value="">{t("project.metadata.none")}</option>}
				{fields.pov !== "" && !isListed && (
					<option value={fields.pov}>{povNote?.title ?? fields.pov}</option>
				)}
				{categories.map(({ name, title, notes }) => (
					<optgroup key={name} label={title}>
						{notes.map(({ filePath, title, reference }) => (
							<option
								key={filePath}
								// Jamais choisi : il ne doit ressembler à aucune référence.
								value={reference ?? `/${filePath}`}
								disabled={reference === null}
							>
								{reference === null
									? t("project.metadata.noteWithoutId", { title })
									: title}
							</option>
						))}
					</optgroup>
				))}
			</SelectField>
			<SummaryField
				path={path}
				summary={fields.summary}
				isLocked={isLocked("summary")}
				isUnreadable={fields.unreadable.includes("summary")}
			/>
			<LabelsField
				path={path}
				labels={fields.labels}
				projectLabels={projectLabels}
				isLocked={isLocked("labels")}
				isUnreadable={fields.unreadable.includes("labels")}
			/>
		</section>
	);
}

/**
 * Liste déroulante du système : celle de shanty-ui n'a ni groupes ni éléments
 * désactivés.
 */
function SelectField({
	label,
	value,
	isLocked,
	isUnreadable,
	warning,
	onChange,
	children,
}: {
	label: string;
	value: string;
	isLocked: boolean;
	isUnreadable: boolean;
	warning?: string;
	onChange: (value: string) => void;
	children: React.ReactNode;
}) {
	const id = useId();
	return (
		<div className="space-y-1">
			<label htmlFor={id} className="block">
				{label}
			</label>
			<select
				id={id}
				className={cn(FIELD, "disabled:opacity-50")}
				value={value}
				disabled={isLocked}
				aria-describedby={warning ? `${id}-warning` : undefined}
				onChange={({ target }) => onChange(target.value)}
			>
				{children}
			</select>
			{warning && (
				<p id={`${id}-warning`} className="text-destructive">
					{warning}
				</p>
			)}
			{isUnreadable && <UnreadableHint />}
		</div>
	);
}

function UnreadableHint() {
	const { t } = useTranslation();
	return <p className="text-destructive">{t("project.metadata.unreadable")}</p>;
}

/**
 * Résumé, enregistré au fil de la saisie avec les textes. Verrouillé, une
 * saisie pas encore enregistrée y reste lisible.
 */
function SummaryField({
	path,
	summary,
	isLocked,
	isUnreadable,
}: {
	path: string;
	summary: string;
	isLocked: boolean;
	isUnreadable: boolean;
}) {
	const { t } = useTranslation();
	const id = useId();
	const draft = useOpenDocumentsStore((state) => state.summaries[path]);
	const language = useTextSettingsStore((state) => state.language);
	const save = useSaveDocuments({ auto: true });
	const conflict = draft?.conflict ?? null;

	return (
		<div className="space-y-1">
			<label htmlFor={id} className="block">
				{t("project.metadata.summary")}
			</label>
			<textarea
				id={id}
				rows={3}
				lang={language ?? undefined}
				className={cn(
					FIELD,
					"field-sizing-content max-h-60 min-h-18 select-text resize-none",
					isLocked && "opacity-50",
				)}
				value={draft?.text ?? summary}
				readOnly={isLocked}
				onChange={({ target }) => typeSummary(path, target.value)}
				onBlur={() => leaveSummary(path)}
			/>
			{isUnreadable && <UnreadableHint />}
			{conflict !== null && (
				<div role="alert" className="space-y-1">
					<p className="text-destructive">
						{t("project.metadata.conflict.description")}
					</p>
					<p className="wrap-anywhere max-h-40 select-text overflow-y-auto whitespace-pre-wrap border-border border-l-2 pl-2">
						{conflict || t("project.metadata.conflict.empty")}
					</p>
					<div className="flex flex-wrap gap-1">
						<Button
							size="sm"
							variant="outlined"
							color="primary"
							onClick={() => takeDiskSummary(path)}
						>
							{t("project.metadata.conflict.take")}
						</Button>
						<Button
							size="sm"
							variant="outlined"
							color="primary"
							onClick={() => {
								keepTypedSummary(path);
								save();
							}}
						>
							{t("project.metadata.conflict.keep")}
						</Button>
					</div>
				</div>
			)}
		</div>
	);
}

/**
 * Étiquettes du document. Celle en cours de saisie est ajoutée par Entrée ou en
 * quittant le champ, le document ou le projet ; Échap l'efface.
 */
function LabelsField({
	path,
	labels,
	projectLabels,
	isLocked,
	isUnreadable,
}: {
	path: string;
	labels: string[];
	projectLabels: string[];
	isLocked: boolean;
	isUnreadable: boolean;
}) {
	const { t, i18n } = useTranslation();
	const id = useId();
	const run = useRunStructure();
	const input = useRef<HTMLInputElement>(null);
	const text = useOpenDocumentsStore(({ labelInput }) =>
		labelInput?.path === path ? labelInput.text : "",
	);
	const setLabelInput = useOpenDocumentsStore((state) => state.setLabelInput);
	const suggestions = [...new Set(projectLabels)]
		.filter((label) => !hasLabel(labels, label))
		.sort((a, b) => a.localeCompare(b, i18n.language));

	const commit = useEffectEvent(() => {
		run(commitLabelInput());
	});
	useEffect(() => () => commit(), []);

	return (
		<div className="space-y-1">
			<label htmlFor={id} className="block">
				{t("project.metadata.labels")}
			</label>
			{labels.length > 0 && (
				<ul className="flex flex-wrap gap-1">
					{labels.map((label) => (
						<li
							key={label}
							className="flex max-w-full items-center gap-x-1 rounded-sm border border-border px-1.5 py-0.5"
						>
							<span className="wrap-anywhere">{label}</span>
							{!isLocked && (
								<button
									type="button"
									className="shrink-0 rounded-sm focus-visible:outline-2 focus-visible:outline-primary"
									aria-label={t("project.metadata.removeLabel", { label })}
									title={t("project.metadata.removeLabel", { label })}
									onClick={() => {
										run(removeLabel(path, label));
										// Le bouton va disparaître.
										input.current?.focus();
									}}
								>
									<HugeiconsIcon icon={Cancel01Icon} size={12} />
								</button>
							)}
						</li>
					))}
				</ul>
			)}
			<input
				ref={input}
				id={id}
				type="text"
				list={`${id}-suggestions`}
				className={cn(FIELD, "select-text disabled:opacity-50")}
				placeholder={t("project.metadata.addLabel")}
				title={t("project.metadata.labelHint")}
				value={text}
				disabled={isLocked}
				onChange={({ target }) => setLabelInput({ path, text: target.value })}
				onBlur={({ target }) => {
					// La fenêtre perd le focus, pas le champ : la saisie continue.
					if (document.activeElement !== target) run(commitLabelInput());
				}}
				onKeyDown={(event) => {
					if (event.nativeEvent.isComposing) return;
					if (event.key === "Enter") {
						event.preventDefault();
						run(commitLabelInput());
					} else if (event.key === "Escape") {
						setLabelInput(null);
					}
				}}
			/>
			<datalist id={`${id}-suggestions`}>
				{suggestions.map((label) => (
					<option key={label} value={label} />
				))}
			</datalist>
			{isUnreadable && <UnreadableHint />}
		</div>
	);
}

export { MetadataPanel };
