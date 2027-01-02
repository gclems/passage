import { type RefObject, useEffect, useMemo, useRef, useState } from "react";

import { categoryPath } from "@/routes/project/-hooks/note-files";
import {
	availableView,
	filterTitles,
	findPlace,
	type PanelView,
} from "@/routes/project/-hooks/panel-view";
import type { Book } from "@/routes/project/-hooks/use-books";
import type { NoteCategory } from "@/routes/project/-hooks/use-notes";
import { useActiveBookStore } from "@/stores/active-book";
import { useActiveDocumentStore } from "@/stores/active-document";

type SetCollapsed = (
	update: (collapsed: ReadonlySet<string>) => ReadonlySet<string>,
) => void;

export type ProjectPanel = {
	container: RefObject<HTMLDivElement | null>;
	view: PanelView;
	setView: (view: PanelView) => void;
	filter: string;
	setFilter: (filter: string) => void;
	/** Chemins à montrer, null sans filtre. */
	visible: ReadonlySet<string> | null;
	/** Chemins des documents et des catégories repliés. */
	collapsed: ReadonlySet<string>;
	setCollapsed: SetCollapsed;
};

/** État du panneau du projet, qui montre tout document qu'on vient d'ouvrir. */
export function useProjectPanel(
	books: Book[],
	activeBook: Book | null,
	noteCategories: NoteCategory[],
): ProjectPanel {
	const container = useRef<HTMLDivElement>(null);
	const [view, setView] = useState<PanelView>("manuscript");
	const [filter, setFilter] = useState("");
	const [collapsed, setCollapsed] = useState<ReadonlySet<string>>(new Set());
	/** Document ouvert, à montrer dès qu'il est dans une liste. */
	const [opened, setOpened] = useState<string | null>(null);
	/** Document dont la ligne est à faire défiler jusqu'à l'écran. */
	const [revealed, setRevealed] = useState<string | null>(null);

	const visible = useMemo(
		() =>
			filterTitles(
				[
					...(activeBook?.nodes ?? []),
					...(activeBook?.unclassified ?? []),
					...(activeBook?.trash ?? []),
					...noteCategories.map(({ name, title, notes }) => ({
						filePath: categoryPath(name),
						title,
						children: notes,
					})),
				],
				filter,
			),
		[activeBook, noteCategories, filter],
	);

	const available = availableView(view, activeBook);
	if (available !== view) setView(available);

	useEffect(
		() =>
			useActiveDocumentStore.subscribe((state, previous) => {
				const { activeDocument, target } = state;
				if (
					activeDocument !== previous.activeDocument ||
					// Résultat de recherche dans le document déjà affiché.
					(target !== null && target !== previous.target)
				) {
					setOpened(activeDocument);
				}
			}),
		[],
	);

	useEffect(() => {
		if (opened === null) return;
		const place = findPlace(opened, books, noteCategories);
		if (!place) return;
		const { book, ancestors } = place;
		if (book !== null) useActiveBookStore.getState().setActiveBook(book);
		setView(place.view);
		setCollapsed(
			(collapsed) =>
				new Set([...collapsed].filter((path) => !ancestors.includes(path))),
		);
		if (!visible?.has(opened)) setFilter("");
		setOpened(null);
		setRevealed(opened);
	}, [opened, books, noteCategories, visible]);

	useEffect(() => {
		if (revealed === null) return;
		container.current
			?.querySelector(`[data-path="${CSS.escape(revealed)}"]`)
			?.scrollIntoView({ block: "nearest" });
		setRevealed(null);
	}, [revealed]);

	return {
		container,
		view: available,
		setView: (view) => {
			setOpened(null);
			setView(view);
		},
		filter,
		setFilter,
		visible,
		collapsed,
		setCollapsed,
	};
}
