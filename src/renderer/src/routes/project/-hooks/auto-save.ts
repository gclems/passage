import { useOpenDocumentsStore } from "@/stores/open-documents";

/** Délai après la dernière frappe. */
export const IDLE_DELAY_MS = 2_000;
/** Délai maximal pendant une frappe continue. */
export const MAX_DELAY_MS = 10_000;
/** Délai avant de retenter ce qui n'a pas pu être enregistré. */
export const RETRY_DELAY_MS = 30_000;

/**
 * Appelle save peu après chaque modification d'un document ou de son résumé, et dès que la
 * fenêtre perd le focus. save renvoie false s'il reste des documents à
 * enregistrer. Renvoie la fonction d'arrêt.
 */
export function startAutoSave(save: () => Promise<boolean>): () => void {
	let idle: ReturnType<typeof setTimeout> | undefined;
	let max: ReturnType<typeof setTimeout> | undefined;
	let retry: ReturnType<typeof setTimeout> | undefined;
	let stopped = false;

	function clear(): void {
		clearTimeout(idle);
		clearTimeout(max);
		clearTimeout(retry);
		max = undefined;
	}

	async function run(): Promise<void> {
		clear();
		const done = await save().catch((error) => {
			console.error(error);
			return false;
		});
		if (done || stopped) return;
		clearTimeout(retry);
		retry = setTimeout(run, RETRY_DELAY_MS);
	}

	const unsubscribe = useOpenDocumentsStore.subscribe((state, previous) => {
		if (
			state.documents === previous.documents &&
			state.summaries === previous.summaries
		) {
			return;
		}
		clearTimeout(idle);
		idle = setTimeout(run, IDLE_DELAY_MS);
		max ??= setTimeout(run, MAX_DELAY_MS);
	});
	window.addEventListener("blur", run);

	return () => {
		stopped = true;
		clear();
		unsubscribe();
		window.removeEventListener("blur", run);
	};
}
