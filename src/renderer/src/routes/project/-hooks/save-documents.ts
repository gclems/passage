import {
	docToMarkdown,
	markdownToDoc,
	parseMarkdown,
	stringifyMarkdown,
} from "@shared/markdown";
import type { Node } from "@tiptap/pm/model";

import { saveSummary } from "@/routes/project/-hooks/document-header";
import {
	removeAllDrafts,
	removeDraft,
	resetDrafts,
	writeDraft,
} from "@/routes/project/-hooks/drafts";
import { useActiveDocumentStore } from "@/stores/active-document";
import { useDocumentFieldsStore } from "@/stores/document-fields";
import {
	isSummaryUnsaved,
	isUnsaved,
	useOpenDocumentsStore,
} from "@/stores/open-documents";

// Une opération à la fois : deux écritures croisées du même fichier pourraient
// y laisser la plus ancienne, et une vérification pendant une écriture la
// prendrait pour un changement extérieur.
let queue: Promise<unknown> = Promise.resolve();

// Documents dont le dernier enregistrement a échoué.
const failing = new Set<string>();

// De même pour leur résumé.
const failingSummaries = new Set<string>();

// Corps du disque déjà reconnu comme identique à un contenu enregistré : évite
// de tout réanalyser à chaque enregistrement automatique.
const knownBodies = new WeakMap<Node, string>();

export function enqueue<T>(task: () => Promise<T>): Promise<T> {
	const result = queue.then(task);
	queue = result.catch(() => undefined);
	return result;
}

export type SummaryProblem = {
	path: string;
	/** conflict : le résumé a aussi changé sur le disque. */
	reason: "conflict" | "failed";
	/** true si l'enregistrement précédent n'avait pas eu ce problème. */
	isNew: boolean;
};

export type SaveResult = {
	/** Chemins des documents qui n'ont pas pu être écrits. */
	failed: string[];
	/** Ceux de failed dont l'enregistrement précédent n'avait pas échoué. */
	newlyFailed: string[];
	/** Chemins des documents changés sur le disque, à trancher d'abord. */
	conflicts: string[];
	/** Résumés qui n'ont pas été écrits. */
	summaries: SummaryProblem[];
};

/**
 * Enregistre tous les documents modifiés, ouverts dans l'éditeur ou non. Ceux
 * qui n'ont pas pu l'être restent modifiés.
 */
export function saveDocuments(): Promise<SaveResult> {
	return enqueue(saveDocumentsInQueue);
}

/** saveDocuments, pour une opération déjà dans la file. */
export function saveDocumentsInQueue(): Promise<SaveResult> {
	return saveAll(false);
}

/**
 * Comme saveDocuments, sans reposer la question d'un conflit que l'utilisateur
 * a remis à plus tard.
 */
export function autoSaveDocuments(): Promise<SaveResult> {
	return enqueue(() => saveAll(true));
}

/** Abandonne les modifications non enregistrées, avant de quitter le projet. */
export function discardDocuments(): Promise<void> {
	return enqueue(async () => {
		// Vidé d'abord : plus rien ne peut être enregistré ni copié ensuite.
		useOpenDocumentsStore.getState().reset();
		await removeAllDrafts();
	});
}

/** Oublie les documents du projet qu'on ferme, sans toucher au disque. */
export function closeDocuments(): void {
	useOpenDocumentsStore.getState().reset();
	useDocumentFieldsStore.getState().reset();
	resetDrafts();
	failing.clear();
	failingSummaries.clear();
}

/**
 * Relit les documents ouverts : recharge ceux qui ne sont pas modifiés, et
 * signale dans useOpenDocumentsStore les conflits des autres.
 */
export function checkExternalChanges(): Promise<void> {
	return enqueue(reloadDocuments);
}

/** checkExternalChanges, pour une opération déjà dans la file. */
export async function reloadDocuments(): Promise<void> {
	// Un conflit dont le document n'est plus modifié n'a plus d'objet.
	const { conflicts, setConflict } = useOpenDocumentsStore.getState();
	const unsaved = unsavedPaths();
	for (const path of Object.keys(conflicts)) {
		if (!unsaved.includes(path)) setConflict(path, null);
	}
	const { documents } = useOpenDocumentsStore.getState();
	await Promise.all(
		Object.keys(documents).map(async (path) => {
			try {
				const content = await window.api.projectFs.readFile(path);
				const { body } = parseMarkdown(content);
				// Lu dans la file : aucune de nos écritures n'est en cours, et
				// body ne peut pas être plus ancien que le contenu enregistré.
				if (!detectConflict(path, body)) reloadIfClean(path, body);
			} catch (error) {
				// Fichier supprimé ou illisible : l'enregistrement le signalera.
				console.error(error);
			}
		}),
	);
	await syncDrafts();
}

/**
 * Ferme des documents dont le fichier vient d'être retiré du projet. À appeler
 * dans la file. Un texte non enregistré reste ouvert.
 */
export async function closeRemovedDocuments(paths: string[]): Promise<void> {
	const { activeDocument, setActiveDocument } =
		useActiveDocumentStore.getState();
	const { documents, removeDocument } = useOpenDocumentsStore.getState();
	const unsaved = [...unsavedPaths(), ...unsavedSummaries()];
	for (const path of paths) {
		if (unsaved.includes(path)) continue;
		if (activeDocument === path) setActiveDocument(null);
		if (!documents[path]) continue;
		removeDocument(path);
		failing.delete(path);
		await removeDraft(path);
	}
}

/** Règle un conflit en chargeant la version du disque dans l'éditeur. */
export function takeDiskVersion(path: string): void {
	const { conflicts, documents, setConflict, setDocument } =
		useOpenDocumentsStore.getState();
	const document = documents[path];
	const conflict = conflicts[path];
	if (!document || !conflict) return;
	const doc = toNode(conflict.body, document.doc);
	setDocument(path, { doc, saved: doc, opened: doc });
	setConflict(path, null);
	enqueue(syncDrafts);
}

/**
 * Règle un conflit en écrivant la version de l'éditeur. Si le fichier a encore
 * changé depuis la question, elle est reposée.
 */
export function keepEditorVersion(path: string): Promise<SaveResult> {
	const { conflicts, documents, setConflict, setSaved } =
		useOpenDocumentsStore.getState();
	const document = documents[path];
	const conflict = conflicts[path];
	if (document && conflict) {
		// La version refusée devient celle sur laquelle on écrit.
		setSaved(path, toNode(conflict.body, document.doc));
		setConflict(path, null);
	}
	return enqueue(() => savePaths([path]));
}

/**
 * Relit le fichier d'un document en conflit, juste avant que l'auteur ne
 * choisisse une version après les avoir comparées. false si ce n'est plus celui
 * qu'il a vu (body) : le conflit est alors mis à jour, ou n'existe plus.
 */
export function isConflictUnchanged(
	path: string,
	body: string,
): Promise<boolean> {
	return enqueue(async () => {
		try {
			const content = await window.api.projectFs.readFile(path);
			detectConflict(path, parseMarkdown(content).body);
		} catch (error) {
			// Supprimé ou illisible : le choix porte sur ce qui a été comparé, et
			// l'enregistrement signalera le problème.
			console.error(error);
		}
		return useOpenDocumentsStore.getState().conflicts[path]?.body === body;
	});
}

/** Laisse un conflit en suspens, jusqu'au prochain enregistrement explicite. */
export function postponeConflict(path: string): void {
	const { conflicts, setConflict } = useOpenDocumentsStore.getState();
	const conflict = conflicts[path];
	if (conflict) setConflict(path, { ...conflict, postponed: true });
}

/** true si path est ce fichier ou ce dossier, ou s'il est dedans. */
const isIn = (target: string) => (path: string) =>
	path === target || path.startsWith(`${target}/`);

/**
 * Enregistre un document, ou tous ceux d'un dossier, avant sa suppression. À
 * appeler dans la file (enqueue). Renvoie false si un texte ne peut pas l'être.
 */
export async function saveBeforeTrash(target: string): Promise<boolean> {
	const paths = unsavedPaths().filter(isIn(target));
	if (paths.length > 0) await savePaths(paths, true);
	const summaries = unsavedSummaries().filter(isIn(target));
	if (summaries.length > 0) await saveSummaries(summaries);
	return !hasUnsavedIn(target);
}

function hasUnsavedIn(target: string): boolean {
	return [...unsavedPaths(), ...unsavedSummaries()].some(isIn(target));
}

/**
 * Envoie un fichier ou un dossier à la corbeille de l'OS, puis ferme ses
 * documents. À appeler dans la file, après saveBeforeTrash. Renvoie false, sans
 * rien supprimer, si du texte a été saisi depuis. checkOpen lève une erreur si
 * le projet a été fermé : le même chemin désignerait un fichier du suivant.
 * remove : façon de le supprimer.
 */
export async function trashPath(
	target: string,
	checkOpen: () => void,
	remove = () => window.api.projectFs.delete(target),
): Promise<boolean> {
	checkOpen();
	if (hasUnsavedIn(target)) return false;

	// Fermé d'abord : rien ne doit être saisi pendant la suppression.
	const { activeDocument, setActiveDocument } =
		useActiveDocumentStore.getState();
	const isActive = activeDocument !== null && isIn(target)(activeDocument);
	if (isActive) setActiveDocument(null);
	try {
		await remove();
	} catch (error) {
		checkOpen();
		if (isActive && useActiveDocumentStore.getState().activeDocument === null) {
			setActiveDocument(activeDocument);
		}
		throw error;
	}
	checkOpen();
	// Un texte saisi entre-temps reste ouvert, et sera copié dans un brouillon.
	const { documents, removeDocument } = useOpenDocumentsStore.getState();
	const unsaved = [...unsavedPaths(), ...unsavedSummaries()];
	await Promise.all(
		Object.keys(documents)
			.filter((path) => isIn(target)(path) && !unsaved.includes(path))
			.map((path) => {
				removeDocument(path);
				failing.delete(path);
				return removeDraft(path);
			}),
	);
	return true;
}

function unsavedPaths(): string[] {
	return Object.entries(useOpenDocumentsStore.getState().documents)
		.filter(([, document]) => isUnsaved(document))
		.map(([path]) => path);
}

function unsavedSummaries(): string[] {
	return Object.entries(useOpenDocumentsStore.getState().summaries)
		.filter(([, summary]) => isSummaryUnsaved(summary))
		.map(([path]) => path);
}

async function saveAll(isAuto: boolean): Promise<SaveResult> {
	// D'abord : le texte est ensuite écrit avec l'en-tête relu.
	const summaries = await saveSummaries(unsavedSummaries());
	return { ...(await savePaths(unsavedPaths(), isAuto)), summaries };
}

async function saveSummaries(paths: string[]): Promise<SummaryProblem[]> {
	const problems: SummaryProblem[] = [];
	for (const path of paths) {
		const { summaries } = useOpenDocumentsStore.getState();
		const wasConflict = (summaries[path]?.conflict ?? null) !== null;
		try {
			if (!(await saveSummary(path))) {
				problems.push({ path, reason: "conflict", isNew: !wasConflict });
			}
			failingSummaries.delete(path);
		} catch (error) {
			console.error(error);
			const isNew = !failingSummaries.has(path);
			problems.push({ path, reason: "failed", isNew });
			failingSummaries.add(path);
		}
	}
	return problems;
}

async function savePaths(paths: string[], isAuto = false): Promise<SaveResult> {
	const result: SaveResult = {
		failed: [],
		newlyFailed: [],
		conflicts: [],
		summaries: [],
	};
	await Promise.all(
		paths.map(async (path) => {
			try {
				if (!(await saveDocument(path, isAuto))) result.conflicts.push(path);
				failing.delete(path);
			} catch (error) {
				console.error(error);
				result.failed.push(path);
				if (!failing.has(path)) result.newlyFailed.push(path);
				failing.add(path);
			}
		}),
	);
	await syncDrafts();
	return result;
}

/** false si le fichier a changé sur le disque : rien n'est alors écrit. */
async function saveDocument(path: string, isAuto: boolean): Promise<boolean> {
	// Front matter relu sur le disque : il a pu changer depuis l'ouverture.
	const content = await window.api.projectFs.readFile(path);
	const { meta, body } = parseMarkdown(content);
	if (detectConflict(path, body)) {
		// On demande à enregistrer : la question ne peut plus attendre.
		if (!isAuto) {
			useOpenDocumentsStore
				.getState()
				.setConflict(path, { body, postponed: false });
		}
		return false;
	}

	// Lu après l'attente, pour le contenu le plus récent. Absent si le projet
	// a été fermé entre-temps : ne surtout pas écrire dans le suivant.
	// Plus modifié (annulation) : rien à écrire, et le fichier a pu changer.
	const document = useOpenDocumentsStore.getState().documents[path];
	if (!document || !isUnsaved(document)) return true;

	const written = stringifyMarkdown({
		meta,
		body: docToMarkdown(document.doc.toJSON()),
	});
	// Identique si on n'a saisi qu'une espace en fin de paragraphe, par exemple.
	if (written !== content) {
		await window.api.projectFs.writeFile(path, written);
	}
	knownBodies.set(document.doc, parseMarkdown(written).body);
	// Une saisie pendant l'écriture laisse le document modifié.
	useOpenDocumentsStore.getState().setSaved(path, document.doc);
	await removeDraft(path);
	return true;
}

/**
 * Compare le corps lu sur le disque à celui sur lequel on écrit, et met à jour
 * le conflit du document. Renvoie true s'il y en a un.
 */
function detectConflict(path: string, body: string): boolean {
	const { documents, conflicts, setConflict, setSaved } =
		useOpenDocumentsStore.getState();
	const document = documents[path];
	if (!document || !isUnsaved(document)) {
		setConflict(path, null);
		return false;
	}

	// Comparés sous leur forme écrite : une autre mise en forme du même texte
	// n'est pas un changement.
	if (isSameBody(document.saved, body)) {
		setConflict(path, null);
		return false;
	}
	// Le même changement a été fait des deux côtés : rien à trancher.
	if (isSameBody(document.doc, body)) {
		setSaved(path, document.doc);
		setConflict(path, null);
		return false;
	}

	// Déjà signalé : on garde le choix de trancher plus tard.
	if (conflicts[path]?.body !== body) {
		setConflict(path, { body, postponed: false });
	}
	return true;
}

/** Recharge un document non modifié dont le fichier a changé. */
function reloadIfClean(path: string, body: string): void {
	const { documents, setDocument } = useOpenDocumentsStore.getState();
	const document = documents[path];
	if (!document || isUnsaved(document)) return;
	if (isSameBody(document.saved, body)) return;
	const doc = toNode(body, document.doc);
	setDocument(path, { doc, saved: doc, opened: doc });
}

/** true si le corps lu sur le disque est la forme écrite du contenu donné. */
function isSameBody(node: Node, body: string): boolean {
	if (knownBodies.get(node) === body) return true;
	const same =
		docToMarkdown(markdownToDoc(body)) === docToMarkdown(node.toJSON());
	if (same) knownBodies.set(node, body);
	return same;
}

/**
 * Copie dans un brouillon ce qui ne peut pas être écrit dans son fichier, et
 * supprime les brouillons des documents qui ne sont plus modifiés. Un nouvel
 * échec de ceux-ci sera de nouveau signalé.
 */
async function syncDrafts(): Promise<void> {
	const { documents, conflicts } = useOpenDocumentsStore.getState();
	await Promise.all(
		Object.entries(documents).map(async ([path, document]) => {
			if (!isUnsaved(document)) {
				failing.delete(path);
				await removeDraft(path);
			} else if (conflicts[path] || failing.has(path)) {
				await writeDraft(path, document);
			}
		}),
	);
}

/** Corps Markdown vers un nœud du même schéma que celui donné. */
function toNode(body: string, { type }: Node): Node {
	return type.schema.nodeFromJSON(markdownToDoc(body));
}
