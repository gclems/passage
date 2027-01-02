import { useEffect } from "react";

import {
	Sidebar,
	type SidebarDisplay,
} from "@/routes/project/-components/sidebar";
import { Counter } from "@/routes/project/-components/tool-bar/counter";
import { MetadataPanel } from "@/routes/project/-components/tool-bar/metadata-panel";
import { SearchPanel } from "@/routes/project/-components/tool-bar/search-panel";
import type { FileCounts } from "@/routes/project/-hooks/count-files";
import type { Book } from "@/routes/project/-hooks/use-books";
import type { NoteCategory } from "@/routes/project/-hooks/use-notes";
import { useFocusModeStore, useIsToolBarShown } from "@/stores/focus-mode";
import { useLayoutStore } from "@/stores/layout";
import { useSearchStore } from "@/stores/search";

/** Compteur et fiche du document affiché, ou recherche quand elle est ouverte. */
function ToolBar({
	books,
	activeBook,
	noteCategories,
	fileCounts,
}: {
	books: Book[];
	activeBook: Book | null;
	noteCategories: NoteCategory[];
	fileCounts: FileCounts;
}) {
	const opened = useLayoutStore((state) => state.toolBarOpened);
	const toggle = useLayoutStore((state) => state.toggleToolBar);
	const isFocusMode = useFocusModeStore((state) => state.enabled);
	const isShownInFocusMode = useIsToolBarShown();
	const isSearching = useSearchStore((state) => state.opened);

	let display: SidebarDisplay = "docked";
	if (isFocusMode) display = isShownInFocusMode ? "overlay" : "hidden";

	// Replier la barre ferme la recherche, qui continuerait sinon sans se voir.
	useEffect(() => {
		if (!opened) useSearchStore.getState().close();
	}, [opened]);

	return (
		<Sidebar side="right" opened={opened} toggle={toggle} display={display}>
			{isSearching ? (
				<SearchPanel books={books} noteCategories={noteCategories} />
			) : (
				<div className="space-y-6">
					<Counter
						books={books}
						activeBook={activeBook}
						fileCounts={fileCounts}
					/>
					<MetadataPanel books={books} noteCategories={noteCategories} />
				</div>
			)}
		</Sidebar>
	);
}

export { ToolBar };
