import { type Document, isMap, isScalar, parseDocument, stringify } from "yaml";

/**
 * Change la valeur texte d'une clé de premier niveau, ou l'ajoute en tête. Le
 * reste du YAML est gardé au caractère près. Lève une erreur s'il est invalide
 * ou n'est pas un objet.
 */
export function setYamlText(
	source: string,
	key: string,
	value: string,
	eol = /\r?\n/.exec(source)?.[0] ?? "\n",
): string {
	const doc = parseDocument(source);
	if (doc.errors.length > 0) throw doc.errors[0];
	if (doc.contents !== null && !isMap(doc.contents)) {
		throw new Error("YAML inattendu : ce n'est pas un objet");
	}
	const line = stringify({ [key]: value }, { lineWidth: 0 }).trimEnd();
	const written = splice(source, doc, key, line, eol);

	// Forme inattendue (« {title: a} », ancre réutilisée…) : on ne garde pas un
	// remplacement qui changerait autre chose que cette valeur.
	const expected = doc.clone();
	const isNew = !expected.has(key);
	expected.set(key, value);
	if (isNew && isMap(expected.contents)) {
		expected.contents.items.unshift(...expected.contents.items.splice(-1));
	}
	const actual = parseDocument(written);
	const isExact =
		actual.errors.length === 0 &&
		JSON.stringify(actual) === JSON.stringify(expected);
	if (isExact) return written;
	return expected.toString().trimEnd() + (source.endsWith("\n") ? eol : "");
}

/** Remplace la valeur de la clé dans le texte, ou ajoute line en tête. */
function splice(
	source: string,
	{ contents }: Document,
	key: string,
	line: string,
	eol: string,
): string {
	const pair = isMap(contents)
		? contents.items.find(
				(item) => isScalar(item.key) && item.key.value === key,
			)
		: undefined;
	const { range } = (pair?.value ?? {}) as { range?: number[] };
	if (!range) return `${line}${eol}${source}`;

	const before = source.slice(0, range[0]);
	const after = source.slice(range[1]);
	// Un bloc « > » ou « | » s'étend jusqu'à la fin de sa dernière ligne.
	const isBlock = source.slice(range[0], range[1]).endsWith("\n");
	return (
		before +
		(/\s$/.test(before) ? "" : " ") +
		line.slice(`${key}: `.length) +
		(isBlock ? eol : after.startsWith("#") ? " " : "") +
		after
	);
}
