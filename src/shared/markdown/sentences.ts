// Découpage en phrases de la sérialisation canonique (SPEC §6.3), version 1.
// Maison plutôt qu'Intl.Segmenter : le même texte doit toujours donner le même
// fichier. Tout changement de règle réécrit les fichiers des projets existants
// et doit donc s'accompagner d'une nouvelle version dans la spec.

import {
	findPandocSyntax,
	NOTE_CALL,
	NOTE_DEFINITION,
	SPAN_END,
} from "./pandoc-syntax";

/** Mots suivis d'un point qui ne finit pas la phrase, sans leur point. */
const ABBREVIATIONS = new Set(
	[
		// Titres. Les lettres seules (« M. », « J. R. R. ») sont toujours exclues.
		["MM", "Mme", "Mmes", "Mlle", "Mlles", "Me", "Mgr", "Dr", "Drs", "Pr"],
		["St", "Ste", "Mr", "Mrs", "Ms", "Prof", "Jr", "Sr"],
		// Renvois et mesures.
		["av", "apr", "cf", "chap", "env", "fig", "pp", "vol", "vs"],
	].flat(),
);

// Ponctuation finale, ce qui la suit sans commencer une phrase (guillemets,
// parenthèses, appel de note, fin de span), puis espaces ordinaires : une
// espace insécable ne se coupe pas.
const SENTENCE_END = new RegExp(
	`([.!?…]+)((?:${NOTE_CALL}|${SPAN_END}|["”’')\\]]|[ \\u00A0\\u202F]*»)*)( +)(?=[^ .!?…»”)\\],;:])`,
	"gu",
);

// Une suite en minuscule continue la phrase : « Viens ! » dit-il.
const CONTINUATION = /^[\s«“"‘'([—–-]*\p{Ll}/u;

// En début de ligne, ce serait une liste, un titre ou une citation Markdown :
// on préfère une ligne plus longue à un échappement. U+FFFC : saut de ligne,
// cf. canonical-inlines.ts.
const BLOCK_MARKER = /^(?:(?:\d+[.)]|[-+])(?:[ \uFFFC]|$)|[#>=~`])/;

const LAST_WORD = /(?:^|[^\p{L}\p{N}])(\p{L}+)$/u;

type Range = { start: number; end: number };

/** Espaces qui séparent deux phrases, dans l'ordre du texte. */
export function sentenceBreaks(text: string): Range[] {
	const breaks: Range[] = [];
	const { spans } = findPandocSyntax(text);
	for (const match of text.matchAll(SENTENCE_END)) {
		const [whole, punctuation, , spaces] = match;
		const end = match.index + whole.length;
		if (spans.some((span) => span.start < end && end < span.end)) continue;
		// En début de ligne, ce serait une nouvelle définition de note.
		if (NOTE_DEFINITION.test(text.slice(end))) continue;
		const next = text.slice(end, end + 20);
		if (CONTINUATION.test(next) || BLOCK_MARKER.test(next)) continue;
		if (punctuation === "." && isAbbreviation(text.slice(0, match.index))) {
			continue;
		}
		breaks.push({ start: end - spaces.length, end });
	}
	return breaks;
}

/** Phrases du texte, dans l'ordre, sans les espaces qui les entourent. */
export function sentenceRanges(text: string): Range[] {
	const starts = [0];
	const ends: number[] = [];
	for (const { start, end } of sentenceBreaks(text)) {
		ends.push(start);
		starts.push(end);
	}
	ends.push(text.length);

	return starts.flatMap((from, index) => {
		const sentence = text.slice(from, ends[index]);
		const start = from + sentence.length - sentence.trimStart().length;
		const end = from + sentence.trimEnd().length;
		return start < end ? [{ start, end }] : [];
	});
}

function isAbbreviation(before: string): boolean {
	// Les derniers caractères suffisent, et évitent de relire tout le texte.
	const word = before.slice(-20).match(LAST_WORD)?.[1];
	if (!word) return false;
	return word.length === 1 || ABBREVIATIONS.has(word);
}
