import { NOTE_DEFINITION } from "./markdown/pandoc-syntax";
import { syntaxRanges } from "./text-count";

// Recherche dans le texte visible (SPEC §6.7). Le texte et la saisie sont
// « pliés » de la même façon avant d'être comparés ; chaque caractère plié garde
// la position de celui dont il vient, pour désigner l'endroit exact du texte.

export type SearchQuery = {
	/** Saisie de l'auteur : toujours du texte littéral. */
	text: string;
	wholeWord: boolean;
	/** Respecter la casse et les accents. */
	exact: boolean;
};

export type TextRange = { start: number; end: number };

/** Texte plié. Le caractère i vient de text.slice(starts[i], ends[i]). */
export type FoldedText = { text: string; starts: number[]; ends: number[] };

// Une lettre et ses accents combinants.
const CLUSTER = /\P{M}\p{M}*|\p{M}+/gu;
// Invisible : trait d'union conditionnel, espace sans chasse…
const INVISIBLE = /^(?![\t\r\n])[\p{Cf}\p{Cc}]/u;
// U+FFFC tient la place d'un saut de ligne dans un paragraphe (cf. flatText).
const SPACE = /^[\s\uFFFC]/u;
const ACCENTS = /[\u0300-\u036F]/g;

/** Signes équivalents, quelles que soient les options. */
const SIGNS: Record<string, string> = {
	"’": "'",
	"‘": "'",
	ʼ: "'",
	"…": "...",
	// Trait d'union insécable.
	"\u2011": "-",
};

/** Lettres qu'Unicode ne décompose pas en une lettre et un accent. */
const LETTERS: Record<string, string> = {
	œ: "oe",
	æ: "ae",
	ß: "ss",
	ø: "o",
	ł: "l",
	đ: "d",
	ς: "σ",
};

/** syntax false : text est un titre ou une saisie, où tout est visible. */
export function foldText(
	text: string,
	{ exact, syntax }: { exact: boolean; syntax: boolean },
): FoldedText {
	const hidden = syntax ? hiddenRanges(text) : [];
	const fold = exact ? foldExact : foldLoose;
	const starts: number[] = [];
	const ends: number[] = [];
	let folded = "";
	let next = 0;
	for (const { 0: cluster, index } of text.matchAll(CLUSTER)) {
		while (next < hidden.length && hidden[next].end <= index) next++;
		if (next < hidden.length && hidden[next].start <= index) continue;
		if (INVISIBLE.test(cluster)) continue;
		const end = index + cluster.length;
		if (SPACE.test(cluster)) {
			// Des espaces qui se suivent en valent une, de quelque sorte qu'elles soient.
			if (folded.endsWith(" ")) {
				ends[ends.length - 1] = end;
				continue;
			}
			folded += " ";
			starts.push(index);
			ends.push(end);
			continue;
		}
		const chars = fold(cluster);
		folded += chars;
		for (let i = 0; i < chars.length; i++) {
			starts.push(index);
			ends.push(end);
		}
	}
	return { text: folded, starts, ends };
}

/** Parties d'un paragraphe qui ne sont pas cherchées, ni montrées. */
export function hiddenRanges(text: string): TextRange[] {
	// Le texte d'une note est cherchable, pas son étiquette.
	const label = NOTE_DEFINITION.exec(text)?.[0];
	if (label === undefined) return syntaxRanges(text);
	return [
		{ start: 0, end: label.length },
		...syntaxRanges(text).filter(({ start }) => start >= label.length),
	];
}

function foldExact(cluster: string): string {
	const composed = cluster.normalize("NFC");
	return SIGNS[composed] ?? composed;
}

// Un texte n'a que quelques centaines de caractères différents.
const loose = new Map<string, string>();

function foldLoose(cluster: string): string {
	const known = loose.get(cluster);
	if (known !== undefined) return known;
	const base = cluster.normalize("NFD").replace(ACCENTS, "").toLowerCase();
	const folded = SIGNS[base] ?? LETTERS[base] ?? base;
	loose.set(cluster, folded);
	return folded;
}

export type Finder = (folded: FoldedText) => TextRange[];

/**
 * Prépare une recherche dans des textes pliés avec la même valeur de exact.
 * null s'il n'y a rien à chercher.
 */
export function createFinder({
	text,
	wholeWord,
	exact,
}: SearchQuery): Finder | null {
	const query = foldText(text, { exact, syntax: false }).text;
	if (query.trim() === "") return null;
	const pattern = new RegExp(toPattern(query), "g");

	return (folded) => {
		const ranges: TextRange[] = [];
		pattern.lastIndex = 0;
		for (;;) {
			const match = pattern.exec(folded.text);
			if (!match) return ranges;
			const start = match.index;
			const end = start + match[0].length;
			if (
				isCharacterEdge(folded, start) &&
				isCharacterEdge(folded, end) &&
				(!wholeWord ||
					(isWordEdge(folded.text, start) && isWordEdge(folded.text, end)))
			) {
				ranges.push({ start: folded.starts[start], end: folded.ends[end - 1] });
			} else {
				pattern.lastIndex = start + 1;
			}
		}
	};
}

const QUOTE = /« ?| ?»|["“”„]/;

/**
 * Expression régulière d'une saisie littérale. Des guillemets droits trouvent
 * des guillemets français, espace intérieure comprise, et inversement.
 */
function toPattern(query: string): string {
	return query
		.split(new RegExp(`(${QUOTE.source})`))
		.map((part, index, parts) => {
			if (index % 2 === 0) return part.replace(/[\\^$.*+?()[\]{}|]/g, "\\$&");
			// Pas d'espace au bord du résultat.
			const before = index > 1 || parts[0] !== "" ? " ?" : "";
			const after =
				index < parts.length - 2 || parts[parts.length - 1] !== "" ? " ?" : "";
			return `(?:«${after}|${before}»|["“”„])`;
		})
		.join("");
}

/** false au milieu d'un caractère, comme entre le « o » et le « e » de « œ ». */
function isCharacterEdge({ starts }: FoldedText, index: number): boolean {
	return (
		index === 0 ||
		index === starts.length ||
		starts[index] !== starts[index - 1]
	);
}

const ENDS_WITH_WORD = /[\p{L}\p{M}\p{N}]$/u;
const STARTS_WITH_WORD = /^[\p{L}\p{M}\p{N}]/u;

/** false entre deux lettres ou chiffres. */
function isWordEdge(text: string, index: number): boolean {
	return !(
		ENDS_WITH_WORD.test(text.slice(Math.max(0, index - 2), index)) &&
		STARTS_WITH_WORD.test(text.slice(index, index + 2))
	);
}

// Longueurs approximatives : l'extrait est coupé entre deux mots.
const EXCERPT_BEFORE = 30;
const EXCERPT_AFTER = 60;

export type Excerpt = { before: string; match: string; after: string };

/** Extrait du texte visible autour d'un résultat. */
export function excerptOf(
	text: string,
	{ start, end }: TextRange,
	hidden = hiddenRanges(text),
): Excerpt {
	const visible = (from: number, to: number): string => {
		let result = "";
		let position = from;
		for (const range of hidden) {
			if (range.end <= position) continue;
			if (range.start >= to) break;
			result += text.slice(position, Math.max(position, range.start));
			position = range.end;
		}
		return (result + text.slice(position, Math.max(position, to))).replace(
			/[\s\uFFFC]+/gu,
			(spaces) => (spaces.length === 1 && spaces !== "\uFFFC" ? spaces : " "),
		);
	};

	const before = visible(0, start);
	const after = visible(end, text.length);
	const cutBefore =
		before.length <= EXCERPT_BEFORE
			? before.trimStart()
			: `… ${before.slice(-EXCERPT_BEFORE).replace(/^\S*\s+/u, "")}`;
	const cutAfter =
		after.length <= EXCERPT_AFTER
			? after.trimEnd()
			: `${after.slice(0, EXCERPT_AFTER).replace(/\s+\S*$/u, "")} …`;
	return { before: cutBefore, match: visible(start, end), after: cutAfter };
}
