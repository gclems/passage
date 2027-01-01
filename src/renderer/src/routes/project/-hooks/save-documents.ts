import {
	docToMarkdown,
	markdownToDoc,
	parseMarkdown,
	stringifyMarkdown,
} from "@shared/markdown";
import type { Node } from "@tiptap/pm/model";

import { isUnsaved, useOpenDocumentsStore } from "@/stores/open-documents";

// Une opération à la fois : deux écritures croisées du même fichier pourraient
// y laisser la plus ancienne, et une vérification pendant une écriture la
// prendrait pour un changement extérieur.
let queue: Promise<unknown> = Promise.resolve();

function enqueue<T>(task: () => Promise<T>): Promise<T> {
	const result = queue.then(task);
	queue = result.catch(() => undefined);
	return result;
}

export type SaveResult = {
	/** Chemins des documents qui n'ont pas pu être écrits. */
	failed: string[];
	/** Chemins des documents changés sur le disque, à trancher d'abord. */
	conflicts: string[];
};

/**
 * Enregistre tous les documents modifiés, ouverts dans l'éditeur ou non. Ceux
 * qui n'ont pas pu l'être restent modifiés.
 */
export function saveDocuments(): Promise<SaveResult> {
	return enqueue(() => savePaths(unsavedPaths()));
}

/**
 * Cherche les documents modifiés dont le fichier a aussi changé sur le disque,
 * et les signale dans useOpenDocumentsStore.
 */
export function checkExternalChanges(): Promise<void> {
	return enqueue(async () => {
		// Un conflit dont le document n'est plus modifié n'a plus d'objet.
		const { conflicts, setConflict } = useOpenDocumentsStore.getState();
		const unsaved = unsavedPaths();
		for (const path of Object.keys(conflicts)) {
			if (!unsaved.includes(path)) setConflict(path, null);
		}
		await Promise.all(
			unsaved.map(async (path) => {
				try {
					const content = await window.api.projectFs.readFile(path);
					detectConflict(path, parseMarkdown(content).body);
				} catch (error) {
					// Fichier supprimé ou illisible : l'enregistrement le signalera.
					console.error(error);
				}
			}),
		);
	});
}

/** Règle un conflit en chargeant la version du disque dans l'éditeur. */
export function takeDiskVersion(path: string): void {
	const { conflicts, documents, setConflict, setDocument } =
		useOpenDocumentsStore.getState();
	const document = documents[path];
	const conflict = conflicts[path];
	if (!document || !conflict) return;
	const doc = toNode(conflict.body, document.doc);
	setDocument(path, { doc, saved: doc });
	setConflict(path, null);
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

/** Laisse un conflit en suspens, jusqu'au prochain enregistrement. */
export function postponeConflict(path: string): void {
	const { conflicts, setConflict } = useOpenDocumentsStore.getState();
	const conflict = conflicts[path];
	if (conflict) setConflict(path, { ...conflict, postponed: true });
}

function unsavedPaths(): string[] {
	return Object.entries(useOpenDocumentsStore.getState().documents)
		.filter(([, document]) => isUnsaved(document))
		.map(([path]) => path);
}

async function savePaths(paths: string[]): Promise<SaveResult> {
	const result: SaveResult = { failed: [], conflicts: [] };
	await Promise.all(
		paths.map(async (path) => {
			try {
				if (!(await saveDocument(path))) result.conflicts.push(path);
			} catch (error) {
				console.error(error);
				result.failed.push(path);
			}
		}),
	);
	return result;
}

/** false si le fichier a changé sur le disque : rien n'est alors écrit. */
async function saveDocument(path: string): Promise<boolean> {
	// Front matter relu sur le disque : il a pu changer depuis l'ouverture.
	const { meta, body } = parseMarkdown(
		await window.api.projectFs.readFile(path),
	);
	if (detectConflict(path, body)) {
		// On veut enregistrer : la question ne peut plus attendre.
		useOpenDocumentsStore
			.getState()
			.setConflict(path, { body, postponed: false });
		return false;
	}

	// Lu après l'attente, pour le contenu le plus récent. Absent si le projet
	// a été fermé entre-temps : ne surtout pas écrire dans le suivant.
	const document = useOpenDocumentsStore.getState().documents[path];
	if (!document) return true;

	await window.api.projectFs.writeFile(
		path,
		stringifyMarkdown({ meta, body: docToMarkdown(document.doc.toJSON()) }),
	);
	// Une saisie pendant l'écriture laisse le document modifié.
	useOpenDocumentsStore.getState().setSaved(path, document.doc);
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
	const disk = docToMarkdown(markdownToDoc(body));
	if (disk === docToMarkdown(document.saved.toJSON())) {
		setConflict(path, null);
		return false;
	}
	// Le même changement a été fait des deux côtés : rien à trancher.
	if (disk === docToMarkdown(document.doc.toJSON())) {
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

/** Corps Markdown vers un nœud du même schéma que celui donné. */
function toNode(body: string, { type }: Node): Node {
	return type.schema.nodeFromJSON(markdownToDoc(body));
}
