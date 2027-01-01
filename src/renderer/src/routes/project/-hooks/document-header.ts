import {
	cleanSummary,
	type DocumentFields,
	readDocumentFields,
	setDocumentField,
	type TextField,
} from "@shared/document-fields";
import { parseMarkdown } from "@shared/markdown";

import { useActiveDocumentStore } from "@/stores/active-document";
import { useDocumentFieldsStore } from "@/stores/document-fields";
import {
	isSummaryUnsaved,
	useOpenDocumentsStore,
} from "@/stores/open-documents";

// Lecture et écriture des métadonnées d'un document. À appeler dans la file.

/** En-tête d'un document invalide : il ne peut pas être modifié. */
export class DocumentHeaderError extends Error {
	constructor(path: string, cause?: unknown) {
		super(`En-tête invalide : ${path}`, { cause });
		this.name = "DocumentHeaderError";
	}
}

/** Choix fait dans la fiche, dont l'écriture attend dans la file. */
type PendingChoice = {
	path: string;
	field: Exclude<TextField, "summary">;
	value: string;
};

let pendingChoices: PendingChoice[] = [];

/** Garde un choix affiché jusqu'à l'appel de la fonction renvoyée. */
export function holdChoice(choice: PendingChoice): () => void {
	pendingChoices.push(choice);
	return () => {
		pendingChoices = pendingChoices.filter((other) => other !== choice);
	};
}

/**
 * Montre les métadonnées qu'on vient de lire ou d'écrire. Les choix plus
 * récents, pas encore écrits, restent affichés.
 */
export function showFields(path: string, fields: DocumentFields | null): void {
	if (useActiveDocumentStore.getState().activeDocument !== path) return;
	const shown = fields && { ...fields };
	for (const choice of pendingChoices) {
		if (shown && choice.path === path) shown[choice.field] = choice.value;
	}
	useDocumentFieldsStore.getState().setCurrent(path, shown);
}

export function parseFields(content: string): DocumentFields | null {
	return readDocumentFields(parseMarkdown(content).meta);
}

/**
 * Compare le résumé lu sur le disque à celui sur lequel on écrit. Un texte non
 * modifié suit le disque ; un texte modifié est gardé, et mis en conflit.
 */
export function reconcileSummary(path: string, onDisk: string): void {
	const { summaries, setSummary } = useOpenDocumentsStore.getState();
	const draft = summaries[path];
	if (!draft) return;
	if (!isSummaryUnsaved(draft)) {
		if (onDisk !== draft.base) setSummary(path, null);
	} else if (onDisk === draft.base || onDisk === cleanSummary(draft.text)) {
		if (onDisk !== draft.base || draft.conflict !== null) {
			setSummary(path, { ...draft, base: onDisk, conflict: null });
		}
	} else if (onDisk !== draft.conflict) {
		setSummary(path, { ...draft, conflict: onDisk });
	}
}

/**
 * Écrit le résumé en cours de saisie. Renvoie false, sans rien écrire, s'il a
 * aussi changé sur le disque : l'auteur choisit dans le panneau.
 */
export async function saveSummary(path: string): Promise<boolean> {
	const content = await window.api.projectFs.readFile(path);
	const summary = () => useOpenDocumentsStore.getState().summaries[path];
	// Lu après l'attente. Absent si le projet a été fermé entre-temps.
	if (!summary()) return true;
	const fields = parseFields(content);
	if (!fields || fields.unreadable.includes("summary")) {
		showFields(path, fields);
		throw new DocumentHeaderError(path);
	}
	reconcileSummary(path, fields.summary);
	const draft = summary();
	if (!draft || !isSummaryUnsaved(draft)) return true;
	if (draft.conflict !== null) {
		showFields(path, fields);
		return false;
	}

	const text = cleanSummary(draft.text);
	const written = setDocumentField(content, "summary", text);
	await window.api.projectFs.writeFile(path, written);
	// Une saisie pendant l'écriture laisse le résumé modifié.
	const current = summary();
	if (current) {
		useOpenDocumentsStore
			.getState()
			.setSummary(path, { ...current, base: text, conflict: null });
		showFields(path, parseFields(written));
	}
	return true;
}
