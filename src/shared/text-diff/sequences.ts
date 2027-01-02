/** Position d'un élément commun dans chacune des deux suites. */
export type Match = [before: number, after: number];

// Différences suivies une à une. Au-delà, le calcul deviendrait trop long (il
// croît avec leur carré) : on s'appuie sur les éléments uniques.
const MAX_CHANGES = 1000;
const MAX_CHANGES_BETWEEN_ANCHORS = 100;

/**
 * Éléments communs à deux suites, dans l'ordre. Le plus grand nombre possible
 * si elles se ressemblent ; sinon un choix raisonnable, en un temps borné.
 */
export function matchSequences(
	before: readonly number[],
	after: readonly number[],
): Match[] {
	const whole = { aFrom: 0, aTo: before.length, bFrom: 0, bTo: after.length };
	return (
		matchRange(before, after, whole, MAX_CHANGES) ??
		matchFromAnchors(before, after)
	);
}

type Range = { aFrom: number; aTo: number; bFrom: number; bTo: number };

/** Algorithme de Myers. null s'il y a plus de maxChanges différences. */
function matchRange(
	a: readonly number[],
	b: readonly number[],
	{ aFrom, aTo, bFrom, bTo }: Range,
	maxChanges: number,
): Match[] | null {
	const start: Match[] = [];
	while (aFrom < aTo && bFrom < bTo && a[aFrom] === b[bFrom]) {
		start.push([aFrom++, bFrom++]);
	}
	const end: Match[] = [];
	while (aFrom < aTo && bFrom < bTo && a[aTo - 1] === b[bTo - 1]) {
		end.push([--aTo, --bTo]);
	}
	end.reverse();
	const n = aTo - aFrom;
	const m = bTo - bFrom;
	if (n === 0 || m === 0) return [...start, ...end];
	if (Math.abs(n - m) > maxChanges) return null;

	// furthest[k + offset] : avancée dans a sur la diagonale k = x - y.
	const limit = Math.min(maxChanges, n + m);
	const offset = limit + 1;
	const furthest = new Int32Array(2 * limit + 3);
	const steps: Int32Array[] = [];
	for (let d = 0; d <= limit; d++) {
		// Seules les diagonales -d-1 à d+1 servent à revenir sur cette étape.
		steps.push(furthest.slice(offset - d - 1, offset + d + 2));
		for (let k = -d; k <= d; k += 2) {
			const isDown =
				k === -d ||
				(k !== d && furthest[offset + k - 1] < furthest[offset + k + 1]);
			let x = isDown ? furthest[offset + k + 1] : furthest[offset + k - 1] + 1;
			// Hors des suites, aucune égalité : x et y restent sans effet.
			while (x < n && x - k < m && a[aFrom + x] === b[bFrom + x - k]) x++;
			furthest[offset + k] = x;
			if (x >= n && x - k >= m) {
				return [...start, ...traceBack(steps, n, m, aFrom, bFrom), ...end];
			}
		}
	}
	return null;
}

function traceBack(
	steps: Int32Array[],
	n: number,
	m: number,
	aFrom: number,
	bFrom: number,
): Match[] {
	const matches: Match[] = [];
	let x = n;
	let y = m;
	for (let d = steps.length - 1; d >= 0; d--) {
		const reached = (k: number) => steps[d][k + d + 1];
		const k = x - y;
		const isDown = k === -d || (k !== d && reached(k - 1) < reached(k + 1));
		const previousK = isDown ? k + 1 : k - 1;
		const previousX = d === 0 ? 0 : reached(previousK);
		const previousY = d === 0 ? 0 : previousX - previousK;
		while (x > previousX && y > previousY) {
			matches.push([aFrom + --x, bFrom + --y]);
		}
		x = previousX;
		y = previousY;
	}
	return matches.reverse();
}

/**
 * Repère les éléments présents une seule fois de chaque côté, garde la plus
 * longue suite qui soit dans le même ordre, puis compare ce qui les sépare.
 */
function matchFromAnchors(a: readonly number[], b: readonly number[]): Match[] {
	const anchors = inSameOrder(uniqueMatches(a, b));
	const matches: Match[] = [];
	let aFrom = 0;
	let bFrom = 0;
	for (const [aTo, bTo] of [...anchors, [a.length, b.length]]) {
		const range = { aFrom, aTo, bFrom, bTo };
		const between =
			matchRange(a, b, range, MAX_CHANGES_BETWEEN_ANCHORS) ??
			matchEdges(a, b, range);
		for (const match of between) matches.push(match);
		if (aTo < a.length) matches.push([aTo, bTo]);
		aFrom = aTo + 1;
		bFrom = bTo + 1;
	}
	return matches;
}

/** Éléments communs au début et à la fin seulement. */
function matchEdges(
	a: readonly number[],
	b: readonly number[],
	{ aFrom, aTo, bFrom, bTo }: Range,
): Match[] {
	const start: Match[] = [];
	while (aFrom < aTo && bFrom < bTo && a[aFrom] === b[bFrom]) {
		start.push([aFrom++, bFrom++]);
	}
	const end: Match[] = [];
	while (aFrom < aTo && bFrom < bTo && a[aTo - 1] === b[bTo - 1]) {
		end.push([--aTo, --bTo]);
	}
	return [...start, ...end.reverse()];
}

function uniqueMatches(a: readonly number[], b: readonly number[]): Match[] {
	const positions = (items: readonly number[]) => {
		const found = new Map<number, number>();
		items.forEach((item, index) => {
			found.set(item, found.has(item) ? -1 : index);
		});
		return found;
	};
	const inAfter = positions(b);
	return [...positions(a)].flatMap(([item, index]): Match[] => {
		const other = inAfter.get(item) ?? -1;
		return index >= 0 && other >= 0 ? [[index, other]] : [];
	});
}

/** Plus longue suite croissante. matches est déjà trié du côté « avant ». */
function inSameOrder(matches: Match[]): Match[] {
	// tails[length] : fin de la meilleure suite de cette longueur.
	const tails: number[] = [];
	const previous: number[] = [];
	matches.forEach(([, after], index) => {
		let low = 0;
		let high = tails.length;
		while (low < high) {
			const middle = (low + high) >> 1;
			if (matches[tails[middle]][1] < after) low = middle + 1;
			else high = middle;
		}
		previous[index] = low > 0 ? tails[low - 1] : -1;
		tails[low] = index;
	});
	const kept: Match[] = [];
	for (let index = tails.at(-1) ?? -1; index >= 0; index = previous[index]) {
		kept.push(matches[index]);
	}
	return kept.reverse();
}
