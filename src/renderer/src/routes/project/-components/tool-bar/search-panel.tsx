import { useEffect, useRef } from "react";

import {
	ArrowDown01Icon,
	ArrowUp01Icon,
	Cancel01Icon,
} from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";
import type { SearchQuery } from "@shared/text-search";
import { useTranslation } from "react-i18next";
import { Button, Checkbox, Input, Radio, RadioGroup } from "shanty-ui";

import { useShortcut } from "@/hooks/use-shortcut";
import {
	focusFirstResult,
	SearchResultList,
} from "@/routes/project/-components/tool-bar/search-result-list";
import { adjacentMatch } from "@/routes/project/-hooks/search-files";
import type { Book } from "@/routes/project/-hooks/use-books";
import type { NoteCategory } from "@/routes/project/-hooks/use-notes";
import { useSearch } from "@/routes/project/-hooks/use-search";
import { useActiveBookStore } from "@/stores/active-book";
import { useActiveDocumentStore } from "@/stores/active-document";
import { useEditorSelectionStore } from "@/stores/editor-selection";
import { type SearchScope, useSearchStore } from "@/stores/search";

const SCOPES: SearchScope[] = ["project", "document"];

/** Recherche dans le projet ou le document affiché, et ses résultats. */
function SearchPanel({
	books,
	noteCategories,
}: {
	books: Book[];
	noteCategories: NoteCategory[];
}) {
	const { t } = useTranslation();
	const panel = useRef<HTMLElement>(null);
	const field = useRef<HTMLInputElement>(null);
	const { scope, includeTrash, query, request, close, setOptions } =
		useSearchStore();
	const search = useSearch(books, noteCategories);

	// biome-ignore lint/correctness/useExhaustiveDependencies: à chaque demande
	useEffect(() => {
		field.current?.focus();
		field.current?.select();
	}, [request]);

	useEffect(() => {
		const onKeyDown = (event: KeyboardEvent) => {
			if (event.key !== "Escape" || event.defaultPrevented) return;
			// Échap annule d'abord la saisie d'un clavier à composition. Ailleurs, il
			// ferme un menu, un dialogue ou le champ d'un titre.
			const { target } = event;
			if (event.isComposing || !(target instanceof Element)) return;
			if (panel.current?.contains(target) || target.closest(".tiptap")) close();
		};
		window.addEventListener("keydown", onKeyDown);
		return () => window.removeEventListener("keydown", onKeyDown);
	}, [close]);

	function setQuery(change: Partial<SearchQuery>): void {
		setOptions({ query: { ...query, ...change } });
	}

	function goTo(step: 1 | -1): void {
		// Les résultats affichés sont encore ceux de la saisie précédente.
		if (!search.results || search.isPending) return;
		const found = adjacentMatch(
			search.results.found,
			search.documents,
			{
				path: useActiveDocumentStore.getState().activeDocument,
				...useEditorSelectionStore.getState(),
			},
			step,
		);
		if (!found) return;
		const { book, filePath } = found.document;
		if (book !== null) useActiveBookStore.getState().setActiveBook(book);
		useActiveDocumentStore.getState().openAt(filePath, {
			query,
			match: found.match,
			// Changer de document recrée l'éditeur, qui perdrait le focus.
			shouldFocus: !panel.current?.contains(document.activeElement),
		});
	}
	const goToNext = () => goTo(1);
	const goToPrevious = () => goTo(-1);
	useShortcut({ code: "F3" }, goToNext);
	useShortcut({ code: "F3", shift: true }, goToPrevious);
	// Équivalent de F3 sous macOS.
	useShortcut({ code: "KeyG", mod: true }, goToNext);
	useShortcut({ code: "KeyG", mod: true, shift: true }, goToPrevious);

	return (
		<search ref={panel} aria-label={t("project.search.title")}>
			<div className="sticky top-0 z-10 -mt-4 space-y-2 bg-surface pt-4 pb-2">
				<div className="flex items-center gap-x-1">
					<h2 className="flex-1 font-semibold text-sm">
						{t("project.search.title")}
					</h2>
					<PanelButton
						icon={ArrowUp01Icon}
						label={t("project.search.previous")}
						onClick={goToPrevious}
					/>
					<PanelButton
						icon={ArrowDown01Icon}
						label={t("project.search.next")}
						onClick={goToNext}
					/>
					<PanelButton
						icon={Cancel01Icon}
						label={t("project.search.close")}
						onClick={close}
					/>
				</div>
				<Input
					ref={field}
					type="text"
					spellCheck={false}
					aria-label={t("project.search.field")}
					placeholder={t("project.search.field")}
					value={query.text}
					onChange={({ target }) => setQuery({ text: target.value })}
					onKeyDown={(event) => {
						if (event.nativeEvent.isComposing) return;
						if (event.key === "Enter") {
							event.preventDefault();
							goTo(event.shiftKey ? -1 : 1);
						} else if (event.key === "ArrowDown") {
							event.preventDefault();
							focusFirstResult(panel.current);
						}
					}}
				/>
			</div>
			<div className="space-y-1 pb-4 text-sm">
				<RadioGroup
					aria-label={t("project.search.scope")}
					value={scope}
					onValueChange={(value) => setOptions({ scope: value as SearchScope })}
				>
					{SCOPES.map((value) => (
						<Radio
							key={value}
							value={value}
							label={t(`project.search.scopes.${value}`)}
						/>
					))}
				</RadioGroup>
				<Checkbox
					label={t("project.search.includeTrash")}
					disabled={scope === "document"}
					checked={includeTrash}
					onCheckedChange={(includeTrash) => setOptions({ includeTrash })}
				/>
				<Checkbox
					label={t("project.search.wholeWord")}
					checked={query.wholeWord}
					onCheckedChange={(wholeWord) => setQuery({ wholeWord })}
				/>
				<Checkbox
					label={t("project.search.exact")}
					checked={query.exact}
					onCheckedChange={(exact) => setQuery({ exact })}
				/>
			</div>
			<SearchResultList
				search={search}
				onLeave={() => field.current?.focus()}
			/>
		</search>
	);
}

function PanelButton({
	icon,
	label,
	onClick,
}: {
	icon: React.ComponentProps<typeof HugeiconsIcon>["icon"];
	label: string;
	onClick: () => void;
}) {
	return (
		<Button
			square
			size="sm"
			variant="ghost"
			aria-label={label}
			title={label}
			onClick={onClick}
		>
			<HugeiconsIcon icon={icon} size={16} />
		</Button>
	);
}

export { SearchPanel };
