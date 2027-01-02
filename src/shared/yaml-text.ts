import {
	type Document,
	isAlias,
	isCollection,
	isMap,
	isScalar,
	isSeq,
	type Node,
	type Pair,
	parseDocument,
	Scalar,
	stringify,
	visit,
	type YAMLMap,
} from "yaml";

// Modifie une clé de premier niveau d'un YAML. Le reste est gardé au caractère
// près, sauf dans une forme inattendue (« {a: 1} » sur plusieurs lignes, ancre
// réutilisée…), où il est réécrit sans rien perdre. Lève une erreur si le YAML
// est invalide ou n'est pas un objet.

/** order : clés connues, dans l'ordre où écrire celles qui s'ajoutent. */
type Options = { eol?: string; order?: readonly string[] };

/**
 * Change la valeur texte d'une clé, ou l'ajoute à sa place dans order, en tête
 * par défaut. value null : la clé est retirée, ou vidée si un commentaire la
 * suit.
 */
export function setYamlText(
	source: string,
	key: string,
	value: string | null,
	{ eol = detectEol(source), order = [] }: Options = {},
): string {
	const detached = detachAnchor(source, key);
	if (detached !== source) {
		return setYamlText(detached, key, value, { eol, order });
	}
	const doc = readMap(source);
	const pair = findPair(doc, key);
	if (value === null)
		return pair ? removeValue(source, doc, pair, eol) : source;

	const lines = stringify({ [key]: value }, { lineWidth: 0 })
		.trimEnd()
		.replaceAll("\n", eol);
	const expected = doc.clone();
	if (rangeOf(pair?.value)) {
		expected.set(key, value);
		const text = lines.slice(`${key}: `.length);
		return checked(
			source,
			replaceValue(source, pair?.value, text, eol),
			expected,
			key,
			eol,
		);
	}
	return addPair(source, expected, { key, value, lines, eol, order });
}

/**
 * Ajoute un texte à la fin d'une liste, créée si besoin. Une valeur seule
 * (« labels: a ») devient le premier élément.
 */
export function addToYamlList(
	source: string,
	key: string,
	item: string,
	{ eol = detectEol(source), order = [] }: Options = {},
): string {
	const detached = detachAnchor(source, key);
	if (detached !== source) {
		return addToYamlList(detached, key, item, { eol, order });
	}
	const doc = readMap(source);
	const expected = doc.clone();
	const pair = findPair(doc, key);
	const value = pair?.value;
	const range = rangeOf(value);
	// « - a », sans le nom de la liste.
	const line = stringify([item], { lineWidth: 0 }).trimEnd();

	if (isSeq(value) && range) {
		listOf(expected, key).push(expected.createNode(item));
		const [start, end] = range;
		if (value.flow) {
			const close = source.lastIndexOf("]", end);
			const added = stringify([item], {
				collectionStyle: "flow",
				lineWidth: 0,
			})
				.trim()
				.slice(1, -1)
				.trim();
			const before = source.slice(0, close).trimEnd();
			const separator = value.items.length > 0 ? ", " : "";
			return checked(
				source,
				before + separator + added + source.slice(close),
				expected,
				key,
				eol,
			);
		}
		const indent = source.slice(lineStart(source, start), start);
		const isEnded = source.slice(0, end).endsWith("\n");
		return checked(
			source,
			source.slice(0, end) +
				(isEnded ? "" : eol) +
				indent +
				line.replaceAll("\n", eol + indent) +
				(isEnded ? eol : "") +
				source.slice(end),
			expected,
			key,
			eol,
		);
	}

	const first =
		isScalar(value) && value.value !== null
			? [keepsForm(value) ? value.value : value.source]
			: [];
	const list = [...first, item];
	const text = stringify(list, { lineWidth: 0 })
		.trimEnd()
		.replace(/^/gm, "  ")
		.replaceAll("\n", eol);
	if (pair && range) {
		expected.set(key, expected.createNode(list));
		// Une liste ne peut pas suivre le commentaire de la valeur : sous lui.
		const comment = commentOf(source, pair);
		const start = (pair.key as Node).range?.[1] ?? 0;
		const colon = source.indexOf(":", start) + 1;
		const end = pairEnd(source, pair);
		const isEnded = source.slice(0, end).endsWith("\n");
		return checked(
			source,
			source.slice(0, colon) +
				(comment ? ` ${comment}` : "") +
				eol +
				text +
				(isEnded ? eol : "") +
				source.slice(end),
			expected,
			key,
			eol,
		);
	}
	const lines = `${key}:${eol}${text}`;
	return addPair(source, expected, { key, value: list, lines, eol, order });
}

/**
 * Textes d'une liste, tels qu'ils sont écrits : « 01 » n'est pas 1. Ce qui n'est
 * pas un texte est ignoré. [] si la clé manque ou n'est pas une liste.
 */
export function readYamlList(source: string, key: string): string[] {
	const doc = parseDocument(source);
	if (doc.errors.length > 0) throw doc.errors[0];
	const value = resolveNode(doc, findPair(doc, key)?.value);
	if (!isSeq(value)) return [];
	return value.items.flatMap((item) => scalarText(doc, item) ?? []);
}

/**
 * Lève une erreur si une clé a une valeur qu'on ne sait pas changer comme une
 * liste : un objet, ou une liste écrite ailleurs (*nom).
 */
export function assertYamlList(source: string, key: string): void {
	const value = findPair(readMap(source), key)?.value;
	if (value && !isSeq(value) && !isScalar(value)) {
		throw new Error(`YAML inattendu : ${key} n'est pas une liste`);
	}
}

/** Retire d'une liste les éléments égaux à item. Vide, elle est retirée. */
export function removeFromYamlList(
	source: string,
	key: string,
	item: string,
	eol = detectEol(source),
): string {
	const doc = readMap(source);
	const pair = findPair(doc, key);
	const value = pair?.value;
	const isItem = (node: unknown) => scalarText(doc, node) === item;
	if (!pair || !value) return source;
	const detached = detachAnchor(source, key);
	if (detached !== source) {
		const written = removeFromYamlList(detached, key, item, eol);
		return written === detached ? source : written;
	}
	if (!isSeq(value)) {
		return isItem(value) ? removeValue(source, doc, pair, eol) : source;
	}
	const removed = value.items.filter(isItem);
	if (removed.length === 0) return source;
	if (removed.length === value.items.length) {
		return removeValue(source, doc, pair, eol);
	}

	const expected = doc.clone();
	const items = listOf(expected, key);
	for (let index = items.length - 1; index >= 0; index--) {
		if (isItem(value.items[index])) items.splice(index, 1);
	}
	let written = source;
	if (value.flow) {
		const [start, end] = rangeOf(value) ?? [0, 0];
		const kept = value.items
			.filter((node) => !isItem(node))
			.map((node) => source.slice(...(rangeOf(node) ?? [0, 0])));
		const text = source.slice(start, end);
		// Sur plusieurs lignes, un commentaire pourrait disparaître.
		if (/[\r\n]/.test(text)) return rewrite(source, expected, key, eol);
		written = `${source.slice(0, start)}[${kept.join(", ")}]${source.slice(end)}`;
	} else {
		for (const node of removed.reverse()) {
			const [start, end] = rangeOf(node) ?? [0, 0];
			written =
				written.slice(0, lineStart(written, start)) +
				written.slice(lineEnd(written, end));
		}
		written = matchEnd(source, written, eol);
	}
	return checked(source, written, expected, key, eol);
}

/**
 * Range les éléments d'une liste par rang croissant, chacun avec ses
 * commentaires. Un élément qui n'est pas un texte est mis à la fin.
 */
export function sortYamlList(
	source: string,
	key: string,
	rank: (item: string) => number,
	eol = detectEol(source),
): string {
	const doc = readMap(source);
	const value = findPair(doc, key)?.value;
	if (!isSeq(value)) return source;
	const detached = detachAnchor(source, key);
	if (detached !== source) {
		const written = sortYamlList(detached, key, rank, eol);
		return written === detached ? source : written;
	}
	const rankOf = (node: unknown) => {
		const text = scalarText(doc, node);
		return text === null ? Number.POSITIVE_INFINITY : rank(text);
	};
	const ranks = value.items.map(rankOf);
	const order = ranks
		.map((_, index) => index)
		// Soustraire donnerait NaN pour deux infinis.
		.sort((a, b) =>
			ranks[a] === ranks[b] ? a - b : ranks[a] < ranks[b] ? -1 : 1,
		);
	if (order.every((from, to) => from === to)) return source;

	const expected = doc.clone();
	const items = listOf(expected, key);
	items.splice(0, items.length, ...order.map((index) => items[index]));
	const ranges = value.items.map((node) => rangeOf(node) ?? [0, 0]);
	const [start, end] = rangeOf(value) ?? [0, 0];
	if (value.flow) {
		const text = source.slice(start, end);
		if (/[\r\n]/.test(text)) return rewrite(source, expected, key, eol);
		const sorted = order.map((index) => source.slice(...ranges[index]));
		return checked(
			source,
			`${source.slice(0, start)}[${sorted.join(", ")}]${source.slice(end)}`,
			expected,
			key,
			eol,
		);
	}
	// Un élément va de la fin du précédent à celle de sa ligne : les commentaires
	// au-dessus de lui le suivent, sauf ceux du premier, qui peuvent parler de
	// toute la liste.
	const ends = ranges.map(([, end]) => lineEnd(source, end));
	const first = lineStart(source, ranges[0][0]);
	const lines = ends.map((end, index) => {
		const line = source.slice(index === 0 ? first : ends[index - 1], end);
		return line.endsWith("\n") ? line : line + eol;
	});
	const written =
		source.slice(0, first) +
		order.map((index) => lines[index]).join("") +
		source.slice(ends[ends.length - 1]);
	return checked(source, matchEnd(source, written, eol), expected, key, eol);
}

/** Valeur d'un nœud simple telle qu'on la lit, null si ce n'en est pas un. */
export function scalarText(doc: Document, node: unknown): string | null {
	const target = resolveNode(doc, node);
	if (!isScalar(target) || target.value === null) return null;
	// Un nombre ou une date garde sa forme écrite.
	return typeof target.value === "string"
		? target.value
		: (target.source ?? String(target.value));
}

/** Suit une référence YAML (*nom) jusqu'au nœud qu'elle désigne. */
export function resolveNode(doc: Document, node: unknown): unknown {
	return isAlias(node) ? node.resolve(doc) : node;
}

/**
 * Si la valeur d'une clé est reprise ailleurs (« a: &nom x », « b: *nom »), la
 * déplace là où elle est reprise en premier : changer la clé ne change alors
 * pas les autres. Lève une erreur si ce n'est pas possible sans rien changer.
 */
function detachAnchor(source: string, key: string): string {
	const doc = readMap(source);
	const value = findPair(doc, key)?.value as Scalar | undefined;
	const range = rangeOf(value);
	if (!value?.anchor || !range) return source;
	let first: [number, number] | undefined;
	visit(doc, {
		Alias(_, alias) {
			if (alias.resolve(doc) !== value) return;
			first = rangeOf(alias);
			return visit.BREAK;
		},
	});
	if (!first) return source;

	const anchor = `&${value.anchor}`;
	const before = source.slice(0, range[0]);
	const anchorStart = before.lastIndexOf(anchor);
	// Entre guillemets : valable partout, même dans une liste « [a, b] ».
	const copy = `${anchor} ${JSON.stringify(value)}`;
	const detached =
		before.slice(0, anchorStart) +
		before.slice(anchorStart + anchor.length).replace(/^[ \t]+/, "") +
		source.slice(range[0], first[0]) +
		copy +
		source.slice(first[1]);
	const actual = parseDocument(detached);
	if (
		actual.errors.length > 0 ||
		JSON.stringify(actual) !== JSON.stringify(doc)
	) {
		throw new Error(`Référence YAML à ${key} impossible à déplacer`);
	}
	return detached;
}

function detectEol(source: string): string {
	return /\r?\n/.exec(source)?.[0] ?? "\n";
}

function readMap(source: string): Document {
	const doc = parseDocument(source);
	if (doc.errors.length > 0) throw doc.errors[0];
	if (doc.contents !== null && !isMap(doc.contents)) {
		throw new Error("YAML inattendu : ce n'est pas un objet");
	}
	return doc;
}

function findPair({ contents }: Document, key: string): Pair | undefined {
	return isMap(contents)
		? contents.items.find(
				(item) => isScalar(item.key) && item.key.value === key,
			)
		: undefined;
}

/** Éléments d'une clé dont on sait que c'est une liste. */
function listOf(doc: Document, key: string): unknown[] {
	const value = findPair(doc, key)?.value;
	return isSeq(value) ? value.items : [];
}

/** Début et fin d'un nœud, sans le commentaire ni les lignes vides qui suivent. */
function rangeOf(node: unknown): [number, number] | undefined {
	const range = (node as Node | null | undefined)?.range;
	return range ? [range[0], range[1]] : undefined;
}

function lineStart(source: string, offset: number): number {
	return source.lastIndexOf("\n", offset - 1) + 1;
}

/** Début de la ligne qui suit offset, ou offset s'il commence déjà une ligne. */
function lineEnd(source: string, offset: number): number {
	if (offset > 0 && source[offset - 1] === "\n") return offset;
	const end = source.indexOf("\n", offset);
	return end === -1 ? source.length : end + 1;
}

/** Fin de la dernière ligne d'une clé. */
function pairEnd(source: string, { key, value }: Pair): number {
	return lineEnd(source, (rangeOf(value) ?? rangeOf(key) ?? [0, 0])[1]);
}

/** Bloc « > » ou « | », qui s'étend jusqu'à la fin de sa dernière ligne. */
function isBlockScalar(node: unknown): node is Scalar {
	return (
		isScalar(node) &&
		(node.type === Scalar.BLOCK_FOLDED || node.type === Scalar.BLOCK_LITERAL)
	);
}

function headerComment({ comment }: Scalar): string | null {
	return comment ? `#${comment.split("\n")[0]}` : null;
}

/** Commentaire sur la même ligne qu'une clé ou que la fin de sa valeur. */
function commentOf(source: string, { key, value }: Pair): string | null {
	const [, keyEnd] = rangeOf(key) ?? [0, 0];
	const [start, end] = rangeOf(value) ?? [keyEnd, keyEnd];
	// « | # note » : le commentaire est dans la valeur, avant le texte.
	if (isBlockScalar(value)) return headerComment(value);
	const before = /^:\s*(#[^\r\n]*)/.exec(source.slice(keyEnd, start))?.[1];
	const after = /^[ \t]*(#[^\r\n]*)/.exec(source.slice(end))?.[1];
	return before ?? (source[end - 1] === "\n" ? null : (after ?? null));
}

/** Remplace une valeur par text, et garde le commentaire qui la suit. */
function replaceValue(
	source: string,
	value: unknown,
	text: string,
	eol: string,
): string {
	const [start, end] = rangeOf(value) ?? [0, 0];
	const before = source.slice(0, start);
	let after = source.slice(end);
	let comment = "";
	if (source.slice(start, end).endsWith("\n")) after = eol + after;
	if (isBlockScalar(value)) {
		const header = headerComment(value);
		if (header) comment = ` ${header}`;
	} else {
		comment = /^[ \t]*#[^\r\n]*/.exec(after)?.[0] ?? "";
		after = after.slice(comment.length);
		if (comment.startsWith("#")) comment = ` ${comment}`;
	}
	// Dans un texte sur plusieurs lignes, il se place après « |- ».
	const firstLine = text.split(eol, 1)[0];
	return (
		before +
		(/\s$/.test(before) ? "" : " ") +
		firstLine +
		comment +
		text.slice(firstLine.length) +
		after
	);
}

/** Retire une clé, ou seulement sa valeur si un commentaire la suit. */
function removeValue(
	source: string,
	doc: Document,
	pair: Pair,
	eol: string,
): string {
	if (isScalar(pair.value) && pair.value.value === null) return source;
	const expected = doc.clone();
	const name = (pair.key as { value: string }).value;
	const start = lineStart(source, rangeOf(pair.key)?.[0] ?? 0);
	const end = pairEnd(source, pair);
	const comment = commentOf(source, pair);
	if (comment) expected.set(name, null);
	else expected.delete(name);
	const line = comment ? `${name}: ${comment}${eol}` : "";
	return checked(
		source,
		matchEnd(source, source.slice(0, start) + line + source.slice(end), eol),
		expected,
		name,
		eol,
	);
}

/** Ajoute une clé après celles qui la précèdent dans order, sinon en tête. */
function addPair(
	source: string,
	expected: Document,
	{
		key,
		value,
		lines,
		eol,
		order,
	}: {
		key: string;
		value: unknown;
		lines: string;
		eol: string;
		order: readonly string[];
	},
): string {
	if (expected.contents === null) expected.contents = expected.createNode({});
	const { items } = expected.contents as YAMLMap;
	const before = order.slice(0, Math.max(order.indexOf(key), 0));
	const index = items.findLastIndex(
		(item) => isScalar(item.key) && before.includes(String(item.key.value)),
	);
	const offset = index === -1 ? 0 : pairEnd(source, items[index]);
	const isEnded = offset === 0 || source[offset - 1] === "\n";
	const written =
		source.slice(0, offset) +
		(isEnded ? "" : eol) +
		lines +
		(isEnded ? eol : "") +
		source.slice(offset);
	items.splice(index + 1, 0, expected.createPair(key, value) as Pair);
	return checked(source, written, expected, key, eol);
}

/** Termine written par une fin de ligne si source en a une, et sinon non. */
function matchEnd(source: string, written: string, eol: string): string {
	if (written === "" || source.endsWith("\n")) return written;
	return written.endsWith(eol) ? written.slice(0, -eol.length) : written;
}

/** written, sauf si autre chose que la valeur voulue y a changé. */
function checked(
	source: string,
	written: string,
	expected: Document,
	key: string,
	eol: string,
): string {
	const actual = parseDocument(written);
	const isExact =
		actual.errors.length === 0 &&
		(JSON.stringify(actual) === JSON.stringify(expected) ||
			(written.trim() === "" && isEmpty(expected)));
	return isExact ? written : rewrite(source, expected, key, eol);
}

function isEmpty({ contents }: Document): boolean {
	return isCollection(contents) && contents.items.length === 0;
}

/** key : clé modifiée. Les autres gardent leur valeur et leur type. */
function rewrite(
	source: string,
	expected: Document,
	key: string,
	eol: string,
): string {
	keepWrittenItems(expected, key);
	return (
		expected.toString({ lineWidth: 0 }).trimEnd().replaceAll("\n", eol) +
		(source.endsWith("\n") ? eol : "")
	);
}

/**
 * Un nom de tome « 01 » serait réécrit « 1 » : entre guillemets, il reste ce
 * qu'il est. Lève une erreur si une autre clé reprend ce nombre (*nom), car elle
 * deviendrait un texte.
 */
function keepWrittenItems(doc: Document, key: string): void {
	const aliased = new Set<unknown>();
	visit(doc, {
		Alias(_, alias) {
			aliased.add(alias.resolve(doc));
		},
	});
	for (const item of listOf(doc, key)) {
		if (!isScalar(item) || keepsForm(item)) continue;
		if (aliased.has(item)) {
			throw new Error(`Référence YAML à ${item.source} dans ${key}`);
		}
		item.value = item.source;
	}
}

/** false pour un nombre que la bibliothèque écrirait autrement que source. */
function keepsForm({ value, source, format, minFractionDigits }: Scalar) {
	if (typeof value !== "number" || source === undefined) return true;
	// Sans le commentaire ni l'ancre, que stringify écrirait aussi.
	const bare = new Scalar(value);
	bare.format = format;
	bare.minFractionDigits = minFractionDigits;
	return stringify(bare).trim() === source;
}
