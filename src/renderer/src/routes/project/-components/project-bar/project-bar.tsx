import { useState } from "react";

import {
	Delete02Icon,
	InboxIcon,
	Search01Icon,
} from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";
import { useTranslation } from "react-i18next";
import { Button, cn, Tabs } from "shanty-ui";

import { BookSwitcher } from "@/routes/project/-components/project-bar/book-switcher";
import { ManuscriptPanel } from "@/routes/project/-components/project-bar/manuscript-panel";
import { NotesSection } from "@/routes/project/-components/project-bar/notes-section";
import { TrashPanel } from "@/routes/project/-components/project-bar/trash-panel";
import { UnclassifiedPanel } from "@/routes/project/-components/project-bar/unclassified-panel";
import { Sidebar } from "@/routes/project/-components/sidebar";
import type { FileCounts } from "@/routes/project/-hooks/count-files";
import { type Book, flattenNodes } from "@/routes/project/-hooks/use-books";
import type { NoteCategory } from "@/routes/project/-hooks/use-notes";
import { useProjectPanel } from "@/routes/project/-hooks/use-project-panel";
import { useFocusModeStore } from "@/stores/focus-mode";
import { useLayoutStore } from "@/stores/layout";

const TABS = ["manuscript", "notes"] as const;

function ProjectBar({
	projectTitle,
	books,
	activeBook,
	noteCategories,
	fileCounts,
}: {
	projectTitle: string;
	books: Book[];
	activeBook: Book | null;
	noteCategories: NoteCategory[];
	fileCounts: FileCounts;
}) {
	const { t } = useTranslation();
	const opened = useLayoutStore((state) => state.projectBarOpened);
	const display = useFocusModeStore((state) => {
		if (!state.enabled) return "docked";
		return state.projectBarShown ? "overlay" : "hidden";
	});
	const toggle = useLayoutStore((state) => state.toggleProjectBar);
	const panel = useProjectPanel(
		books,
		activeBook,
		noteCategories,
		display === "hidden",
	);
	const { container, view, setView, filter, setFilter, visible } = panel;
	/** Place de l'action de la liste affichée, dans le pied. */
	const [footer, setFooter] = useState<HTMLElement | null>(null);

	const asides = [
		{
			view: "unclassified",
			icon: InboxIcon,
			total: activeBook?.unclassified.length ?? 0,
		},
		{
			view: "trash",
			icon: Delete02Icon,
			total: flattenNodes(activeBook?.trash ?? []).length,
		},
	] as const;

	return (
		<Sidebar
			side="left"
			opened={opened}
			toggle={toggle}
			display={display}
			scrollable={false}
		>
			<div ref={container} className="flex h-full flex-col">
				{/* À droite, la place du bouton qui replie la barre. */}
				<div className="pt-3 pr-7 pl-2.5">
					<h2 className="truncate px-2 font-semibold text-[15px]">
						{projectTitle}
					</h2>
					<BookSwitcher
						books={books}
						activeBook={activeBook}
						fileCounts={fileCounts}
					/>
				</div>
				<Tabs
					className="flex min-h-0 flex-1 flex-col"
					// Ni l'un ni l'autre pour les non classés et la corbeille.
					value={view === "manuscript" || view === "notes" ? view : null}
					onValueChange={setView}
				>
					<div className="space-y-2 px-2.5 pt-2.5">
						<Tabs.List className="border-none *:data-[slot=tabs-indicator]:hidden">
							{TABS.map((tab) => (
								<Tabs.Tab
									key={tab}
									value={tab}
									className="h-[30px] flex-1 rounded-md font-normal hover:bg-foreground/5 data-active:bg-foreground/10 data-active:font-semibold data-active:text-foreground"
								>
									{t(`project.categories.${tab}`)}
								</Tabs.Tab>
							))}
						</Tabs.List>
						<div className="flex h-[30px] items-center gap-x-2 rounded-md border border-foreground/25 px-2 focus-within:outline-2 focus-within:outline-accent-foreground">
							<HugeiconsIcon
								icon={Search01Icon}
								size={16}
								className="shrink-0"
							/>
							<input
								type="text"
								spellCheck={false}
								aria-label={t("project.panel.filter")}
								placeholder={t("project.panel.filter")}
								className="min-w-0 flex-1 select-text outline-none placeholder:text-foreground/95"
								value={filter}
								onChange={({ target }) => setFilter(target.value)}
								onKeyDown={({ key, nativeEvent }) => {
									if (key === "Escape" && !nativeEvent.isComposing) {
										setFilter("");
									}
								}}
							/>
						</div>
					</div>
					{/* Gardées dans la page : changer d'onglet ne perd ni leur
					    défilement, ni leurs comptes. */}
					<Tabs.Panel
						keepMounted
						value="manuscript"
						className="flex min-h-0 flex-1 flex-col p-0"
					>
						{activeBook && (
							<ManuscriptPanel
								key={activeBook.name}
								book={activeBook}
								fileCounts={fileCounts}
								panel={panel}
								footer={view === "manuscript" ? footer : null}
							/>
						)}
					</Tabs.Panel>
					<Tabs.Panel
						keepMounted
						value="notes"
						className="flex min-h-0 flex-1 flex-col p-0"
					>
						<NotesSection
							categories={noteCategories}
							panel={panel}
							footer={view === "notes" ? footer : null}
						/>
					</Tabs.Panel>
					{activeBook && view === "unclassified" && (
						<UnclassifiedPanel book={activeBook} visible={visible} />
					)}
					{activeBook && view === "trash" && (
						<TrashPanel
							key={activeBook.name}
							book={activeBook}
							visible={visible}
							footer={footer}
						/>
					)}
				</Tabs>
				<div className="flex min-h-[44px] items-center gap-x-1 border-border border-t px-2.5">
					<div ref={setFooter} className="flex min-w-0 flex-1" />
					{asides.map(({ view: aside, icon, total }) => {
						if (total === 0) return null;
						const label = t(`project.categories.${aside}`, { total });
						return (
							<Button
								key={aside}
								size="sm"
								variant="ghost"
								className={cn(
									"gap-x-1.5 font-normal",
									view === aside && "bg-foreground/10",
								)}
								aria-label={label}
								aria-pressed={view === aside}
								title={label}
								onClick={() => setView(view === aside ? "manuscript" : aside)}
							>
								<HugeiconsIcon icon={icon} size={16} />
								{total}
							</Button>
						);
					})}
				</div>
			</div>
		</Sidebar>
	);
}

export { ProjectBar };
