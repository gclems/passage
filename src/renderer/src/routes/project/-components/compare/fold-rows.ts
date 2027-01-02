import type { Row } from "@shared/text-diff";

export type Part =
	/** change : numéro du changement, null pour un paragraphe inchangé. */
	| { kind: "row"; row: Row; change: number | null }
	/** Paragraphes inchangés, à replier. */
	| { kind: "fold"; rows: Row[] };

/** Paragraphes inchangés montrés de chaque côté d'un changement. */
const CONTEXT = 1;

/** Replie ce qui n'a pas changé, sauf juste autour des changements. */
export function foldRows(rows: Row[]): Part[] {
	const parts: Part[] = [];
	let change = 0;
	let index = 0;
	while (index < rows.length) {
		if (rows[index].kind !== "same") {
			parts.push({ kind: "row", row: rows[index++], change: change++ });
			continue;
		}
		const start = index;
		while (index < rows.length && rows[index].kind === "same") index++;
		const from = start === 0 ? start : start + CONTEXT;
		const to = index === rows.length ? index : index - CONTEXT;
		// Un seul paragraphe prendrait autant de place replié.
		const isFolded = to - from > 1;
		for (let position = start; position < index; position++) {
			if (isFolded && position === from) {
				parts.push({ kind: "fold", rows: rows.slice(from, to) });
			}
			if (isFolded && position >= from && position < to) continue;
			parts.push({ kind: "row", row: rows[position], change: null });
		}
	}
	return parts;
}
