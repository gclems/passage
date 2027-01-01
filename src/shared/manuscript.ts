import {
	type Document,
	isAlias,
	isMap,
	isScalar,
	isSeq,
	Pair,
	parse,
	parseDocument,
	Scalar,
	visit,
	YAMLMap,
} from "yaml";

// Structure d'un tome (manuscript.yaml, SPEC §5.2). On lit l'arbre YAML plutôt
// que ses valeurs : ce qu'on ne comprend pas doit survivre à l'écriture.

export type ManuscriptEntry = {
	/** Identifiant du document : son fichier est <id>.md, dans le dossier du tome. */
	id: string;
	children: ManuscriptEntry[];
};

export type Manuscript = {
	title: string;
	story: ManuscriptEntry[];
	trash: ManuscriptEntry[];
};

const ID_ALPHABET = "abcdefghijklmnopqrstuvwxyz0123456789";
const ID_LENGTH = 8;

/** Nouvel identifiant neutre (« k3f9a2c1 »), à vérifier absent du tome. */
export function createDocumentId(): string {
	for (;;) {
		const bytes = crypto.getRandomValues(new Uint8Array(ID_LENGTH));
		const id = Array.from(
			bytes,
			(byte) => ID_ALPHABET[byte % ID_ALPHABET.length],
		).join("");
		// « 12345678 » ou « 1234e567 » seraient des nombres pour un lecteur YAML.
		if (parse(id) === id) return id;
	}
}

/**
 * Un nom lisible est accepté, même dans un sous-dossier (« partie/ch »), pour
 * les anciens projets. Il ne peut ni sortir du dossier du tome, ni désigner un
 * fichier ou un dossier caché.
 */
export function isDocumentId(id: string): boolean {
	return id
		.split("/")
		.every(
			(name) =>
				name !== "" &&
				name.trim() === name &&
				!name.startsWith(".") &&
				!/[\\\p{Cc}]/u.test(name),
		);
}

/** Nom du fichier d'un document du manuscrit. */
export function documentFile(id: string): string {
	return `${id}.md`;
}

/**
 * Deux identifiants de même clé peuvent désigner le même fichier, sur un disque
 * qui ignore la casse ou la forme Unicode des accents (macOS, Windows).
 */
export function documentKey(id: string): string {
	return id.normalize("NFC").toLowerCase();
}

/** Élément tel qu'écrit dans le fichier. */
type Item = {
	/** null : ne désigne aucun document possible. */
	id: string | null;
	children: Item[];
	/** Clés de l'élément que Passage ne connaît pas. */
	extras: Pair[];
	/** L'élément sans ses enfants, à garder tel quel s'il est illisible. */
	node: unknown;
};

/** legacy : ancienne forme, où un document est désigné par son fichier. */
function readId(node: unknown, legacy: boolean): string | null {
	if (!isScalar(node)) return null;
	// Un nombre garde sa forme écrite : 00012345 n'est pas 12345.
	const text = typeof node.value === "string" ? node.value : node.source;
	if (text === undefined || node.value === null) return null;
	const id = legacy ? text.replace(/\.md$/, "") : text;
	return isDocumentId(id) ? id : null;
}

/** Suit une référence YAML (*nom) jusqu'au nœud qu'elle désigne. */
type Resolve = (node: unknown) => unknown;

// Au-delà, le fichier se répète ou se contient lui-même.
const MAX_ALIASES = 100;

function aliasResolver(doc: Document, onAlias?: () => void): Resolve {
	let count = 0;
	return (node) => {
		if (!isAlias(node)) return node;
		count++;
		if (count > MAX_ALIASES) throw new Error("Trop de références YAML");
		onAlias?.();
		return node.resolve(doc);
	};
}

/** Documents d'un élément de liste : un seul, sauf dans l'ancienne forme. */
function readItem(source: unknown, resolve: Resolve): Item[] {
	const node = resolve(source);
	if (!isMap(node) || node.items.length === 0) {
		return [{ id: readId(node, true), children: [], extras: [], node }];
	}
	if (node.has("id")) {
		const rest = node.clone() as YAMLMap;
		rest.delete("children");
		return [
			{
				id: readId(resolve(node.get("id", true)), false),
				children: readItems(node.get("children", true), resolve),
				extras: rest.items.filter(({ key }) => !isKey(key, "id")),
				node: rest,
			},
		];
	}

	// Ancienne forme : « chapter1.md: [...] », parfois plusieurs par tiret. Une
	// autre clé, sans .md, est une clé inconnue du premier document.
	const isDocument = ({ key }: Pair, index: number) =>
		index === 0 || (isScalar(key) && /\.md$/.test(String(key.value)));
	const extras = node.items.filter((pair, index) => !isDocument(pair, index));
	return node.items.filter(isDocument).map(({ key, value }, index) => {
		const item = {
			id: readId(resolve(key), true),
			children: readItems(value, resolve),
			extras: index === 0 ? extras : [],
		};
		if (item.extras.length === 0) return { ...item, node: key };
		const rest = new YAMLMap();
		rest.items.push(new Pair(key, new Scalar(null)), ...extras);
		return { ...item, node: rest };
	});
}

function readItems(source: unknown, resolve: Resolve): Item[] {
	const node = resolve(source);
	if (isSeq(node)) return node.items.flatMap((item) => readItem(item, resolve));
	// Un seul élément, sans tiret.
	if (isMap(node) || (isScalar(node) && node.value !== null)) {
		return readItem(node, resolve);
	}
	return [];
}

function isKey(key: unknown, name: string): boolean {
	return (isScalar(key) ? key.value : key) === name;
}

function readDocument(content: string): Document {
	const doc = parseDocument(content);
	if (doc.errors.length > 0) throw doc.errors[0];
	return doc;
}

type Sections = { title: string; story: Item[]; trash: Item[] };

function readSections(doc: Document, onAlias?: () => void): Sections {
	const { contents } = doc;
	if (!isMap(contents)) return { title: "", story: [], trash: [] };
	const resolve = aliasResolver(doc, onAlias);
	const title = contents.get("title");
	return {
		title: typeof title === "string" ? title : "",
		story: [
			...readItems(contents.get("story", true), resolve),
			// Ancien nom de story.
			...readItems(contents.get("structuration", true), resolve),
		],
		trash: readItems(contents.get("trash", true), resolve),
	};
}

/**
 * Documents d'une liste, chacun une seule fois. Les enfants d'un élément
 * illisible ou en double prennent sa place, plutôt que de disparaître avec lui.
 */
function toEntries(items: Item[], seen: Set<string>): ManuscriptEntry[] {
	return items.flatMap(({ id, children }) => {
		if (id === null || seen.has(id)) return toEntries(children, seen);
		seen.add(id);
		return [{ id, children: toEntries(children, seen) }];
	});
}

/** Lit un manuscript.yaml. Seul un YAML syntaxiquement invalide lève une erreur. */
export function parseManuscript(content: string): Manuscript {
	const { title, story, trash } = readSections(readDocument(content));
	const seen = new Set<string>();
	return {
		title,
		story: toEntries(story, seen),
		trash: toEntries(trash, seen),
	};
}

/**
 * Titres écrits en commentaire à côté des identifiants. Ils peuvent être
 * périmés : à n'utiliser que pour un document dont le fichier est illisible.
 */
export function readTitleComments(content: string): Map<string, string> {
	const titles = new Map<string, string>();
	visit(readDocument(content), {
		Pair(_, { key, value }) {
			if (!isKey(key, "id") || !isScalar(value)) return;
			const id = readId(value, false);
			const title = value.comment?.trim();
			if (id !== null && title) titles.set(id, title);
		},
	});
	return titles;
}

/** Clés inconnues d'un document listé plusieurs fois. */
function mergeExtras({ id, extras }: Item, known: Pair[] = []): Pair[] {
	const merged = [...known];
	for (const pair of extras) {
		const name = JSON.stringify(pair.key);
		const same = merged.find(({ key }) => JSON.stringify(key) === name);
		if (!same) merged.push(pair);
		else if (JSON.stringify(same) !== JSON.stringify(pair)) {
			throw new Error(`Document en double : ${id}, deux valeurs pour ${name}`);
		}
	}
	return merged;
}

/**
 * Forme canonique d'un manuscript.yaml (SPEC §5.2).
 *
 * titles : titre de chaque document par identifiant, écrit en commentaire.
 * previous : contenu actuel du fichier, dont on garde les clés inconnues et
 * les éléments illisibles. Un document absent de manuscript, lui, n'est plus
 * listé : c'est à l'appelant de partir de la structure lue dans previous.
 *
 * Lève une erreur, plutôt que de perdre quelque chose, si previous est
 * invalide, utilise des références YAML dans ses listes, ou donne deux valeurs
 * à la même clé d'un document en double.
 */
export function stringifyManuscript(
	{ title, story, trash }: Manuscript,
	titles: ReadonlyMap<string, string>,
	previous = "",
): string {
	const doc = readDocument(previous);
	if (doc.contents === null) doc.contents = doc.createNode({});
	// Écrire par-dessus perdrait ce que le fichier contient.
	if (!isMap(doc.contents)) throw new Error("manuscript.yaml inattendu");
	const root = doc.contents as YAMLMap;
	const before = readSections(doc, () => {
		throw new Error(
			"manuscript.yaml contient des références YAML (*nom) : écriture refusée",
		);
	});

	const extras = new Map<string, Pair[]>();
	const unreadable = { story: [] as unknown[], trash: [] as unknown[] };
	const collect = (items: Item[], section: "story" | "trash") => {
		for (const item of items) {
			if (item.id === null) unreadable[section].push(item.node);
			else extras.set(item.id, mergeExtras(item, extras.get(item.id)));
			collect(item.children, section);
		}
	};
	collect(before.story, "story");
	collect(before.trash, "trash");

	const seen = new Set<string>();
	const toNode = ({ id, children }: ManuscriptEntry): unknown => {
		if (!isDocumentId(id)) throw new Error(`Identifiant invalide : ${id}`);
		if (seen.has(id)) throw new Error(`Identifiant en double : ${id}`);
		seen.add(id);

		const idNode = doc.createNode(id);
		const comment = titles
			.get(id)
			?.replace(/[\s\p{Cc}]+/gu, " ")
			.trim();
		if (comment) idNode.comment = ` ${comment}`;
		const node = doc.createNode({}) as YAMLMap;
		node.items.push(
			doc.createPair("id", idNode) as Pair,
			...(extras.get(id) ?? []),
		);
		if (children.length > 0) {
			node.items.push(doc.createPair("children", children.map(toNode)) as Pair);
		}
		return node;
	};

	// Un titre qui n'est pas du texte a été lu comme vide : on n'y touche pas.
	if (title !== before.title) root.set("title", title);
	root.set(
		"story",
		doc.createNode([...story.map(toNode), ...unreadable.story]),
	);
	root.set(
		"trash",
		doc.createNode([...trash.map(toNode), ...unreadable.trash]),
	);
	root.delete("structuration");

	const order = ["title", "story", "trash"];
	const rank = ({ key }: Pair) => {
		const index = order.findIndex((name) => isKey(key, name));
		return index === -1 ? order.length : index;
	};
	root.items.sort((a, b) => rank(a) - rank(b));
	// Sans limite de largeur : une valeur longue reste sur sa ligne.
	return doc.toString({ lineWidth: 0 });
}
