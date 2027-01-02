import { useEffect } from "react";

import { Sidebar } from "@/routes/project/-components/sidebar";
import { Counter } from "@/routes/project/-components/tool-bar/counter";
import { MetadataPanel } from "@/routes/project/-components/tool-bar/metadata-panel";
import { SearchPanel } from "@/routes/project/-components/tool-bar/search-panel";
import type { Book } from "@/routes/project/-hooks/use-books";
import type { NoteCategory } from "@/routes/project/-hooks/use-notes";
import { useFocusModeStore } from "@/stores/focus-mode";
import { useLayoutStore } from "@/stores/layout";
import { useSearchStore } from "@/stores/search";

/** Compteur et fiche du document affiché, ou recherche quand elle est ouverte. */
function ToolBar({
	books,
	activeBook,
	noteCategories,
}: {
	books: Book[];
	activeBook: Book | null;
	noteCategories: NoteCategory[];
}) {
	const opened = useLayoutStore((state) => state.toolBarOpened);
	const toggle = useLayoutStore((state) => state.toggleToolBar);
	const isFocusMode = useFocusModeStore((state) => state.enabled);
	const closeSearch = useSearchStore((state) => state.close);
	const isSearching = useSearchStore((state) => state.opened);

	// Replier la barre ferme la recherche, qui continuerait sinon sans se voir.
	useEffect(() => {
		if (!opened) useSearchStore.getState().close();
	}, [opened]);

	return (
		<Sidebar
			side="right"
			opened={opened}
			// Le mode concentration ne montre que la recherche : la replier la ferme,
			// et la barre sera comme avant à la sortie.
			toggle={isFocusMode ? closeSearch : toggle}
			hidden={isFocusMode && !isSearching}
		>
			{isSearching ? (
				<SearchPanel books={books} noteCategories={noteCategories} />
			) : (
				<div className="space-y-6">
					<Counter books={books} activeBook={activeBook} />
					<MetadataPanel books={books} noteCategories={noteCategories} />
				</div>
			)}
		</Sidebar>
	);
}

export { ToolBar };
