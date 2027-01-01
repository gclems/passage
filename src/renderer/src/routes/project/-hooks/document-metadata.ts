import {
	addDocumentLabel,
	type DocumentFields,
	removeDocumentLabel,
	setDocumentField,
	type TextField,
} from "@shared/document-fields";

import {
	cleanTitle,
	runOperation,
} from "@/routes/project/-hooks/document-files";
import {
	DocumentHeaderError,
	holdChoice,
	parseFields,
	showFields,
} from "@/routes/project/-hooks/document-header";
import { useDocumentFieldsStore } from "@/stores/document-fields";
import {
	isSummaryUnsaved,
	useOpenDocumentsStore,
} from "@/stores/open-documents";
import { useProjectTreeStore } from "@/stores/project-tree";

// Modifications des métadonnées d'un document du manuscrit, une clé à la fois.

/** Le champ a changé hors de Passage depuis son affichage. */
export class FieldChangedError extends Error {
	constructor() {
		super("Le champ a changé entre-temps");
		this.name = "FieldChangedError";
	}
}

/**
 * Modifie l'en-tête relu sur le disque, puis le montre. edit peut refuser par
 * une erreur. release : à appeler avant, pour ne plus afficher le choix écrit.
 */
function editFields(
	path: string,
	field: TextField | "labels",
	edit: (content: string, fields: DocumentFields) => string,
	release: () => void = () => undefined,
): Promise<void> {
	const { session } = useProjectTreeStore.getState();
	return runOperation(async (checkOpen) => {
		const content = await window.api.projectFs.readFile(path);
		let fields = parseFields(content);
		checkOpen();
		try {
			if (!fields || fields.unreadable.includes(field)) {
				throw new DocumentHeaderError(path);
			}
			const written = edit(content, fields);
			if (written === content) return;
			await window.api.projectFs.writeFile(path, written);
			fields = parseFields(written);
		} finally {
			release();
			if (useProjectTreeStore.getState().session === session) {
				showFields(path, fields);
			}
		}
	}).finally(release);
}

/**
 * Change le type, le statut ou le point de vue. Si la valeur du disque n'est
 * plus celle qui était affichée (previous), rien n'est écrit.
 */
export function changeField(
	path: string,
	field: Exclude<TextField, "summary">,
	value: string,
	previous: string,
): Promise<void> {
	// Montré tout de suite : un second choix part alors du premier.
	const release = holdChoice({ path, field, value });
	const { current } = useDocumentFieldsStore.getState();
	if (current?.path === path) showFields(path, current.fields);
	return editFields(
		path,
		field,
		(content, fields) => {
			if (fields[field] === value) return content;
			if (fields[field] !== previous) throw new FieldChangedError();
			return setDocumentField(content, field, value);
		},
		release,
	);
}

/** Ajoute une étiquette à celles du disque, sauf si elle y est déjà. */
export function addLabel(path: string, label: string): Promise<void> {
	return editFields(path, "labels", (content) =>
		addDocumentLabel(content, label),
	);
}

export function removeLabel(path: string, label: string): Promise<void> {
	return editFields(path, "labels", (content) =>
		removeDocumentLabel(content, label),
	);
}

/** Ajoute l'étiquette en cours de saisie, remise dans son champ en cas d'échec. */
export async function commitLabelInput(): Promise<void> {
	const { labelInput, setLabelInput } = useOpenDocumentsStore.getState();
	if (!labelInput) return;
	setLabelInput(null);
	const label = cleanTitle(labelInput.text);
	if (label === "") return;
	const { session } = useProjectTreeStore.getState();
	try {
		await addLabel(labelInput.path, label);
	} catch (error) {
		if (
			useProjectTreeStore.getState().session === session &&
			!useOpenDocumentsStore.getState().labelInput
		) {
			setLabelInput(labelInput);
		}
		throw error;
	}
}

/** Saisie dans le résumé, enregistrée peu après comme le texte du document. */
export function typeSummary(path: string, text: string): void {
	const { summaries, setSummary } = useOpenDocumentsStore.getState();
	const { current } = useDocumentFieldsStore.getState();
	const onDisk = current?.path === path ? current.fields?.summary : undefined;
	const draft = summaries[path] ?? { base: onDisk ?? "", conflict: null };
	setSummary(path, { ...draft, text });
}

/** Fin de la saisie : le champ suit de nouveau le fichier. */
export function leaveSummary(path: string): void {
	const { summaries, setSummary } = useOpenDocumentsStore.getState();
	const draft = summaries[path];
	if (draft && !isSummaryUnsaved(draft)) setSummary(path, null);
}

/** Règle un conflit de résumé en reprenant celui du fichier. */
export function takeDiskSummary(path: string): void {
	useOpenDocumentsStore.getState().setSummary(path, null);
}

/** Règle un conflit de résumé : la saisie remplacera la version refusée. */
export function keepTypedSummary(path: string): void {
	const { summaries, setSummary } = useOpenDocumentsStore.getState();
	const draft = summaries[path];
	if (draft && draft.conflict !== null) {
		setSummary(path, { ...draft, base: draft.conflict, conflict: null });
	}
}
