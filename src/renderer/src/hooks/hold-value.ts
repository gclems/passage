/**
 * Transmet à show les valeurs reçues, en gardant chacune affichée au moins
 * duration ms. Ce qui arrive entre-temps attend, et seul le dernier état est
 * montré ensuite. null (rien à montrer) laisse aussitôt la place.
 */
export function createHold<T>(
	show: (value: T | null) => void,
	duration: number,
): { set: (value: T | null) => void; cancel: () => void } {
	let timer: ReturnType<typeof setTimeout> | undefined;
	let waiting: { value: T | null } | null = null;

	function set(value: T | null): void {
		if (timer !== undefined) {
			waiting = { value };
			return;
		}
		show(value);
		if (value === null) return;
		timer = setTimeout(() => {
			timer = undefined;
			const next = waiting;
			waiting = null;
			if (next) set(next.value);
		}, duration);
	}

	return { set, cancel: () => clearTimeout(timer) };
}
