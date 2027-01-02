import { markdownToDoc } from "../markdown/to-doc";
import { type Block, docToBlocks } from "./blocks";
import { pairSimilar } from "./pairs";
import { type Match, matchSequences } from "./sequences";
import { isInvisible, type Token, tokenize, visibleText } from "./tokens";

export { type Block, blockRuns, type Run } from "./blocks";

export { isInvisible };

// Comparaison de deux textes pour un lecteur : par paragraphe, puis par mot dans
// un paragraphe retouché.

/** Positions dans le texte d'un paragraphe. */
type Span = { from: number; to: number };

/**
 * Partie d'un paragraphe retouché. typography : se lit pareil, mais un
 * caractère diffère (sorte d'espace, d'apostrophe…). format : même texte, en
 * gras ou en italique d'un seul côté.
 */
export type Segment =
	| { change: "same" | "typography" | "format"; before: Span; after: Span }
	| { change: "removed"; before: Span; after: null }
	| { change: "added"; before: null; after: Span };

/**
 * Ce qui a changé dans un paragraphe. quote : mis en citation ou retiré, ou
 * citations réunies ou séparées.
 */
export type BlockChange = "text" | "typography" | "format" | "quote";

export type Row =
	| { kind: "same"; before: Block; after: Block }
	| {
			kind: "changed";
			before: Block;
			after: Block;
			changes: BlockChange[];
			segments: Segment[];
	  }
	| { kind: "removed"; before: Block; after: null }
	| { kind: "added"; before: null; after: Block };

/** Compare deux corps Markdown, sans leur en-tête. */
export function compareTexts(before: string, after: string): Row[] {
	return compareBlocks(
		docToBlocks(markdownToDoc(before)),
		docToBlocks(markdownToDoc(after)),
	);
}

type Prepared = {
	block: Block;
	tokens: Token[];
	/** Numéro de chaque élément de tokens : le même pour un même texte visible. */
	ids: number[];
	/** Numéro du paragraphe entier. */
	id: number;
	/** Numéros des mots, triés. */
	words: Int32Array;
};

export function compareBlocks(before: Block[], after: Block[]): Row[] {
	const numbers = new Map<string, number>();
	const numberOf = (key: string): number => {
		const known = numbers.get(key);
		if (known !== undefined) return known;
		numbers.set(key, numbers.size);
		return numbers.size - 1;
	};
	const prepare = (block: Block): Prepared => {
		const tokens = tokenize(block.text);
		const ids = tokens.map(({ key }) => numberOf(key));
		return {
			block,
			tokens,
			ids,
			// Le préfixe ne peut pas commencer un mot. Du texte entier, pas de sa
			// découpe, qu'un caractère invisible peut changer.
			id: numberOf(`\n${block.kind}\n${visibleText(block.text)}`),
			words: Int32Array.from(
				ids.filter((_, index) => tokens[index].isWord),
			).sort(),
		};
	};
	const a = before.map(prepare);
	const b = after.map(prepare);

	const rows: Row[] = [];
	const same = matchSequences(
		a.map(({ id }) => id),
		b.map(({ id }) => id),
	);
	eachGap(same, a.length, b.length, (gap, match) => {
		const removed = a.slice(gap.aFrom, gap.aTo);
		const added = b.slice(gap.bFrom, gap.bTo);
		const pairs = pairSimilar(
			removed.map(({ words }) => words),
			added.map(({ words }) => words),
		);
		eachGap(pairs, removed.length, added.length, (gap, pair) => {
			for (const { block } of removed.slice(gap.aFrom, gap.aTo)) {
				rows.push({ kind: "removed", before: block, after: null });
			}
			for (const { block } of added.slice(gap.bFrom, gap.bTo)) {
				rows.push({ kind: "added", before: null, after: block });
			}
			if (pair) rows.push(compareBlock(removed[pair[0]], added[pair[1]]));
		});
		if (match) rows.push(compareBlock(a[match[0]], b[match[1]]));
	});
	return rows;
}

type Gap = { aFrom: number; aTo: number; bFrom: number; bTo: number };

/** Parcourt ce qui sépare les éléments communs, chacun suivi du commun suivant. */
function eachGap(
	matches: Match[],
	aLength: number,
	bLength: number,
	visit: (gap: Gap, match: Match | null) => void,
): void {
	let aFrom = 0;
	let bFrom = 0;
	for (const match of matches) {
		visit({ aFrom, aTo: match[0], bFrom, bTo: match[1] }, match);
		aFrom = match[0] + 1;
		bFrom = match[1] + 1;
	}
	visit({ aFrom, aTo: aLength, bFrom, bTo: bLength }, null);
}

function compareBlock(a: Prepared, b: Prepared): Row {
	const before = a.block;
	const after = b.block;
	const segments = compareTokens(a, b);
	const found = new Set(segments.map(({ change }) => change));
	const changes: BlockChange[] = [];
	const textChanges = segments.filter(({ change }) =>
		["removed", "added"].includes(change),
	);
	const isHidden =
		a.id === b.id ||
		textChanges.every(({ before: a, after: b }) =>
			isInvisible(
				a ? before.text.slice(a.from, a.to) : after.text.slice(b?.from, b?.to),
			),
		);
	if (!isHidden) changes.push("text");
	if (found.has("typography") || (isHidden && textChanges.length > 0)) {
		changes.push("typography");
	}
	if (found.has("format")) changes.push("format");
	if (
		before.quoteDepth !== after.quoteDepth ||
		before.openedQuotes !== after.openedQuotes
	) {
		changes.push("quote");
	}
	return changes.length === 0
		? { kind: "same", before, after }
		: {
				kind: "changed",
				before,
				after,
				changes,
				segments,
			};
}

function compareTokens(a: Prepared, b: Prepared): Segment[] {
	const segments: Segment[] = [];
	const matches = joinReplacements(matchSequences(a.ids, b.ids), a, b);
	eachGap(matches, a.tokens.length, b.tokens.length, (gap, match) => {
		const removed = spanOf(a.tokens, gap.aFrom, gap.aTo);
		const added = spanOf(b.tokens, gap.bFrom, gap.bTo);
		if (removed) {
			segments.push({ change: "removed", before: removed, after: null });
		}
		if (added) segments.push({ change: "added", before: null, after: added });
		if (!match) return;
		const before = spanOf(a.tokens, match[0], match[0] + 1);
		const after = spanOf(b.tokens, match[1], match[1] + 1);
		if (!before || !after) return;
		const change = compareSpans(a.block, before, b.block, after);
		const last = segments.at(-1);
		if (last?.change === change) {
			last.before.to = before.to;
			last.after.to = after.to;
		} else {
			segments.push({ change, before, after });
		}
	});
	return segments;
}

function spanOf(tokens: Token[], from: number, to: number): Span | null {
	return from < to ? { from: tokens[from].from, to: tokens[to - 1].to } : null;
}

/**
 * « grand chat » devenu « petit chien » se lit mieux comme un seul remplacement
 * que comme deux, séparés par une espace commune.
 */
function joinReplacements(matches: Match[], a: Prepared, b: Prepared): Match[] {
	return matches.filter(([before, after], index) => {
		if (a.tokens[before].key !== " ") return true;
		const previous = matches[index - 1] ?? [-1, -1];
		const next = matches[index + 1] ?? [a.tokens.length, b.tokens.length];
		const isReplacedAround =
			before - previous[0] > 1 &&
			after - previous[1] > 1 &&
			next[0] - before > 1 &&
			next[1] - after > 1;
		return !isReplacedAround;
	});
}

/** Compare deux parties qui se lisent pareil. */
function compareSpans(
	a: Block,
	before: Span,
	b: Block,
	after: Span,
): "same" | "typography" | "format" {
	if (
		a.text.slice(before.from, before.to) !== b.text.slice(after.from, after.to)
	) {
		return "typography";
	}
	for (let index = 0; index < before.to - before.from; index++) {
		if (a.marks[before.from + index] !== b.marks[after.from + index]) {
			return "format";
		}
	}
	return "same";
}
