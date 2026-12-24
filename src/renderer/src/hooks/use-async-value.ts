import { useEffect, useState } from "react";

/**
 * Résultat de load, rappelé à chaque fois que la fonction change (à mémoïser
 * avec useCallback). Une lecture lente n'écrase jamais le résultat d'une plus
 * récente. load renvoie undefined pour garder la valeur courante ; un échec
 * remet la valeur initiale.
 */
export function useAsyncValue<T>(
	load: () => Promise<T> | T | undefined,
	initialValue: T,
): T {
	// Figée au premier rendu : un littéral ne relance pas la lecture.
	const [initial] = useState(() => initialValue);
	const [value, setValue] = useState<T>(() => initialValue);

	useEffect(() => {
		const result = load();
		if (result === undefined) return;
		if (!(result instanceof Promise)) {
			setValue(() => result);
			return;
		}

		let cancelled = false;
		result.then(
			(value) => {
				if (!cancelled) setValue(() => value);
			},
			(error) => {
				if (cancelled) return;
				console.error(error);
				setValue(() => initial);
			},
		);

		return () => {
			cancelled = true;
		};
	}, [load, initial]);

	return value;
}
