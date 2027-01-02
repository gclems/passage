import type { Match } from "./sequences";

/** Part de mots communs à partir de laquelle un paragraphe est « modifié ». */
const MIN_SIMILARITY = 0.5;

// Ressemblances calculées au plus par côté et par tranche : chaque paragraphe
// n'est comparé qu'à ceux placés à peu près au même endroit.
const MAX_COMPARISONS = 200_000;
const MIN_REACH = 20;
const MAX_SLICE = 2000;

/**
 * Retrouve, entre deux suites de paragraphes différents, ceux qui sont le même
 * texte retouché, dans l'ordre. Un paragraphe est donné par les numéros de ses
 * mots, triés.
 */
export function pairSimilar(
	before: readonly Int32Array[],
	after: readonly Int32Array[],
): Match[] {
	const longest = Math.max(before.length, after.length);
	const slices = Math.ceil(longest / MAX_SLICE);
	const pairs: Match[] = [];
	for (let slice = 0; slice < slices; slice++) {
		const cut = (length: number, index: number) =>
			Math.floor((length * index) / slices);
		const aFrom = cut(before.length, slice);
		const bFrom = cut(after.length, slice);
		const found = pairSlice(
			before.slice(aFrom, cut(before.length, slice + 1)),
			after.slice(bFrom, cut(after.length, slice + 1)),
			Math.max(MIN_REACH, Math.floor(MAX_COMPARISONS / longest)),
		);
		for (const [a, b] of found) pairs.push([a + aFrom, b + bFrom]);
	}
	return pairs;
}

const SKIP_BEFORE = 0;
const SKIP_AFTER = 1;
const PAIR = 2;

/** Choix, sans croisement, dont la somme des ressemblances est la plus grande. */
function pairSlice(
	before: readonly Int32Array[],
	after: readonly Int32Array[],
	reach: number,
): Match[] {
	const width = after.length + 1;
	const choices = new Uint8Array((before.length + 1) * width);
	let previous = new Float64Array(width);
	let current = new Float64Array(width);
	for (let i = 1; i <= before.length; i++) {
		const expected = (i * after.length) / before.length;
		for (let j = 1; j < width; j++) {
			const score =
				Math.abs(j - expected) <= reach
					? similarity(before[i - 1], after[j - 1])
					: 0;
			let best = previous[j];
			let choice = SKIP_BEFORE;
			if (current[j - 1] > best) {
				best = current[j - 1];
				choice = SKIP_AFTER;
			}
			if (score > 0 && previous[j - 1] + score > best) {
				best = previous[j - 1] + score;
				choice = PAIR;
			}
			current[j] = best;
			choices[i * width + j] = choice;
		}
		[previous, current] = [current, previous];
	}

	const pairs: Match[] = [];
	let i = before.length;
	let j = after.length;
	while (i > 0 && j > 0) {
		const choice = choices[i * width + j];
		if (choice === PAIR) pairs.push([--i, --j]);
		else if (choice === SKIP_AFTER) j--;
		else i--;
	}
	return pairs.reverse();
}

/** Part de mots communs, de 0 à 1. 0 si elle est trop faible. */
function similarity(a: Int32Array, b: Int32Array): number {
	const total = a.length + b.length;
	// Le plus court, même repris en entier, ne suffirait pas.
	if (
		total === 0 ||
		(2 * Math.min(a.length, b.length)) / total < MIN_SIMILARITY
	) {
		return 0;
	}
	let common = 0;
	for (let i = 0, j = 0; i < a.length && j < b.length; ) {
		if (a[i] === b[j]) {
			common++;
			i++;
			j++;
		} else if (a[i] < b[j]) i++;
		else j++;
	}
	const score = (2 * common) / total;
	return score >= MIN_SIMILARITY ? score : 0;
}
