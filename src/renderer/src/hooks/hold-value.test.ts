import { afterEach, beforeEach, expect, it, vi } from "vitest";

import { createHold } from "./hold-value";

const show = vi.fn<(value: string | null) => void>();
const shown = () => show.mock.calls.map(([value]) => value);

beforeEach(() => {
	vi.useFakeTimers();
	show.mockReset();
});
afterEach(() => {
	vi.useRealTimers();
});

it("garde une valeur brève le temps de la lire", () => {
	const hold = createHold(show, 1000);
	hold.set("recherche");
	vi.advanceTimersByTime(100);
	hold.set(null);
	vi.advanceTimersByTime(899);
	expect(shown()).toEqual(["recherche"]);
	vi.advanceTimersByTime(1);
	expect(shown()).toEqual(["recherche", null]);
});

it("ne retarde pas la fin d'une valeur déjà restée assez longtemps", () => {
	const hold = createHold(show, 1000);
	hold.set("recherche");
	vi.advanceTimersByTime(5000);
	hold.set(null);
	hold.set("recherche");
	expect(shown()).toEqual(["recherche", null, "recherche"]);
});

it("ne montre que le dernier état reçu pendant l'attente", () => {
	const hold = createHold(show, 1000);
	hold.set("recherche");
	hold.set("téléchargement");
	hold.set(null);
	vi.advanceTimersByTime(5000);
	expect(shown()).toEqual(["recherche", null]);
});

it("garde aussi la valeur suivante, et s'arrête quand on l'annule", () => {
	const hold = createHold(show, 1000);
	hold.set("recherche");
	hold.set("téléchargement");
	vi.advanceTimersByTime(1000);
	hold.set(null);
	vi.advanceTimersByTime(999);
	expect(shown()).toEqual(["recherche", "téléchargement"]);
	hold.cancel();
	vi.advanceTimersByTime(5000);
	expect(shown()).toEqual(["recherche", "téléchargement"]);
});
