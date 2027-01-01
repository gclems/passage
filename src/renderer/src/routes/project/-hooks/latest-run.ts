// Durée de calcul avant de rendre la main à l'interface, en millisecondes.
const MAX_BLOCKING_TIME = 10;

/**
 * Pour un calcul long, relancé quand ses données changent : la fonction créée
 * est à appeler au début de chaque lancement. Elle donne de quoi rendre la main
 * à l'interface entre deux étapes, puis savoir si un lancement plus récent a
 * rendu celui-ci inutile : il doit alors s'arrêter.
 */
export function createLatestRun(): () => () => Promise<boolean> {
	let lastRun = 0;

	return () => {
		lastRun++;
		const run = lastRun;
		let start = performance.now();
		return async () => {
			if (performance.now() - start > MAX_BLOCKING_TIME) {
				await new Promise((resolve) => setTimeout(resolve));
				start = performance.now();
			}
			return run !== lastRun;
		};
	};
}
