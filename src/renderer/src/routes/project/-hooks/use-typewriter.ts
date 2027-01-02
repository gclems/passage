import { useEffect } from "react";

import { useTypewriterStore } from "@/stores/typewriter";

/** Tient à jour useTypewriterStore, dont la valeur est gardée par le main. */
export function useTypewriter(): void {
	useEffect(() => {
		let changed = false;
		const unsubscribe = window.api.onTypewriterChange((enabled) => {
			changed = true;
			useTypewriterStore.setState({ enabled });
		});
		window.api.getTypewriter().then((enabled) => {
			if (!changed) useTypewriterStore.setState({ enabled });
		});
		return unsubscribe;
	}, []);
}
