import type { Manuscript, ManuscriptEntry } from "./manuscript";

// Opérations sur la structure d'un tome. Aucune ne modifie le manuscrit reçu :
// s'il n'y a rien à changer, c'est lui qui est renvoyé.

/** Emplacement dans story, désigné par un autre document : l'ordre a pu changer. */
export type Position =
	| { place: "before" | "after" | "inside"; id: string }
	| { place: "end" };

/** Déplacement d'un cran, au clavier ou par le menu. */
export type Direction = "up" | "down" | "indent" | "outdent";

/** Le document visé n'est plus là où l'opération l'attend. */
export class MissingEntryError extends Error {
	constructor(id: string) {
		super(`Document absent de la structure : ${id}`);
		this.name = "MissingEntryError";
	}
}

/** Identifiants d'une liste, enfants compris, dans l'ordre de lecture. */
export function entryIds(entries: ManuscriptEntry[]): string[] {
	return entries.flatMap(({ id, children }) => [id, ...entryIds(children)]);
}

function findEntry(
	entries: ManuscriptEntry[],
	id: string,
): ManuscriptEntry | undefined {
	for (const entry of entries) {
		const found = entry.id === id ? entry : findEntry(entry.children, id);
		if (found) return found;
	}
	return undefined;
}

/** Remplace une entrée, où qu'elle soit, par celles que renvoie replace. */
function replaceEntry(
	entries: ManuscriptEntry[],
	id: string,
	replace: (entry: ManuscriptEntry) => ManuscriptEntry[],
): ManuscriptEntry[] {
	return entries.flatMap((entry) =>
		entry.id === id
			? replace(entry)
			: [{ ...entry, children: replaceEntry(entry.children, id, replace) }],
	);
}

function place(
	entries: ManuscriptEntry[],
	entry: ManuscriptEntry,
	position: Position,
): ManuscriptEntry[] {
	if (position.place === "end") return [...entries, entry];
	if (!findEntry(entries, position.id)) {
		throw new MissingEntryError(position.id);
	}
	return replaceEntry(entries, position.id, (target) => {
		switch (position.place) {
			case "before":
				return [entry, target];
			case "after":
				return [target, entry];
			case "inside":
				return [{ ...target, children: [...target.children, entry] }];
		}
	});
}

/** Ajoute à story un document que le manuscrit ne liste pas encore. */
export function insertEntry(
	manuscript: Manuscript,
	id: string,
	position: Position,
): Manuscript {
	const { story, trash } = manuscript;
	if (entryIds([...story, ...trash]).includes(id)) {
		throw new Error(`Document déjà listé : ${id}`);
	}
	return { ...manuscript, story: place(story, { id, children: [] }, position) };
}

/** Déplace un document et ses enfants. Jamais dans sa propre descendance. */
export function moveEntry(
	manuscript: Manuscript,
	id: string,
	position: Position,
): Manuscript {
	const entry = findEntry(manuscript.story, id);
	if (!entry) throw new MissingEntryError(id);
	if (position.place !== "end") {
		if (position.id === id) return manuscript;
		if (findEntry(entry.children, position.id)) {
			throw new Error(`Déplacement de ${id} dans sa propre descendance`);
		}
	}
	const rest = replaceEntry(manuscript.story, id, () => []);
	return { ...manuscript, story: place(rest, entry, position) };
}

/** Où mène un déplacement d'un cran, null s'il est impossible. */
function shiftPosition(
	entries: ManuscriptEntry[],
	id: string,
	direction: Direction,
	parent: string | null = null,
): Position | null {
	const index = entries.findIndex((entry) => entry.id === id);
	if (index === -1) {
		for (const entry of entries) {
			const position = shiftPosition(entry.children, id, direction, entry.id);
			if (position) return position;
		}
		return null;
	}
	const previous = entries[index - 1]?.id;
	const next = entries[index + 1]?.id;
	switch (direction) {
		case "up":
			return previous === undefined ? null : { place: "before", id: previous };
		case "down":
			return next === undefined ? null : { place: "after", id: next };
		case "indent":
			return previous === undefined ? null : { place: "inside", id: previous };
		case "outdent":
			return parent === null ? null : { place: "after", id: parent };
	}
}

/** Déplace un document d'un cran parmi ses voisins, ou change son niveau. */
export function shiftEntry(
	manuscript: Manuscript,
	id: string,
	direction: Direction,
): Manuscript {
	if (!findEntry(manuscript.story, id)) throw new MissingEntryError(id);
	const position = shiftPosition(manuscript.story, id, direction);
	return position ? moveEntry(manuscript, id, position) : manuscript;
}

/** Met un document et ses enfants à la fin de la corbeille. */
export function trashEntry(manuscript: Manuscript, id: string): Manuscript {
	const entry = findEntry(manuscript.story, id);
	if (!entry) throw new MissingEntryError(id);
	return {
		...manuscript,
		story: replaceEntry(manuscript.story, id, () => []),
		trash: [...manuscript.trash, entry],
	};
}

/** Remet un document de la corbeille et ses enfants à la fin du manuscrit. */
export function restoreEntry(manuscript: Manuscript, id: string): Manuscript {
	const entry = findEntry(manuscript.trash, id);
	if (!entry) throw new MissingEntryError(id);
	return {
		...manuscript,
		story: [...manuscript.story, entry],
		trash: replaceEntry(manuscript.trash, id, () => []),
	};
}

/** Retire des entrées. Leurs enfants qui restent prennent leur place. */
export function removeEntries(
	manuscript: Manuscript,
	ids: Iterable<string>,
): Manuscript {
	const removed = new Set(ids);
	const keep = (entries: ManuscriptEntry[]): ManuscriptEntry[] =>
		entries.flatMap(({ id, children }) =>
			removed.has(id) ? keep(children) : [{ id, children: keep(children) }],
		);
	return {
		...manuscript,
		story: keep(manuscript.story),
		trash: keep(manuscript.trash),
	};
}
