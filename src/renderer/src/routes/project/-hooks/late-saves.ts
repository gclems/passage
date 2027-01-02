import type { Node } from "@tiptap/pm/model";

import { MAX_DELAY_MS } from "@/routes/project/-hooks/auto-save";
import {
	adoptNode,
	isSummaryUnsaved,
	isUnsaved,
	useOpenDocumentsStore,
} from "@/stores/open-documents";

/** Au-delà, l'enregistrement automatique a échoué ou attend une réponse. */
export const LATE_DELAY_MS = MAX_DELAY_MS + 5_000;

/** Contenu du disque : un nœud pour un texte, une chaîne pour un résumé. */
type Saved = Node | string;

type Wait = {
	saved: Saved;
	isLate: boolean;
	timer: ReturnType<typeof setTimeout>;
};

/**
 * Appelle onChange quand un texte, un résumé ou une étiquette reste trop
 * longtemps sans être enregistré, puis quand il n'y en a plus. Le délai de
 * chacun repart à chacun de ses enregistrements : une frappe continue le laisse
 * toujours modifié, et un autre document enregistré ne dit rien de lui. Renvoie
 * la fonction d'arrêt.
 */
export function watchLateSaves(
	onChange: (isLate: boolean) => void,
): () => void {
	const waits = new Map<string, Wait>();
	let wasLate = false;

	function notify(): void {
		const isLate = [...waits.values()].some((wait) => wait.isLate);
		if (isLate === wasLate) return;
		wasLate = isLate;
		onChange(isLate);
	}

	function update(): void {
		const unsaved = listUnsaved();
		for (const [key, { timer }] of waits) {
			if (unsaved.has(key)) continue;
			clearTimeout(timer);
			waits.delete(key);
		}
		for (const [key, saved] of unsaved) {
			const current = waits.get(key);
			if (current && isSame(current.saved, saved)) {
				current.saved = saved;
				continue;
			}
			clearTimeout(current?.timer);
			const wait: Wait = {
				saved,
				isLate: false,
				timer: setTimeout(() => {
					wait.isLate = true;
					notify();
				}, LATE_DELAY_MS),
			};
			waits.set(key, wait);
		}
		notify();
	}

	update();
	const unsubscribe = useOpenDocumentsStore.subscribe(update);
	return () => {
		unsubscribe();
		for (const { timer } of waits.values()) clearTimeout(timer);
	};
}

function listUnsaved(): Map<string, Saved> {
	const { documents, summaries, labelInput } = useOpenDocumentsStore.getState();
	const unsaved = new Map<string, Saved>();
	for (const [path, document] of Object.entries(documents)) {
		if (isUnsaved(document)) unsaved.set(`text:${path}`, document.saved);
	}
	for (const [path, summary] of Object.entries(summaries)) {
		if (isSummaryUnsaved(summary)) unsaved.set(`summary:${path}`, summary.base);
	}
	if (labelInput && labelInput.text.trim() !== "") {
		unsaved.set(`label:${labelInput.path}`, "");
	}
	return unsaved;
}

/** Rouvrir un document recrée ses nœuds, sans qu'il ait été enregistré. */
function isSame(a: Saved, b: Saved): boolean {
	if (a === b) return true;
	if (typeof a === "string" || typeof b === "string") return false;
	return adoptNode(a, b.type.schema).eq(b);
}
