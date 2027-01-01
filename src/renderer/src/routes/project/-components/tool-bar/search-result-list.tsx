import { useEffect, useMemo, useRef, useState } from "react";

import {
	type Excerpt,
	excerptOf,
	hiddenRanges,
	type SearchQuery,
} from "@shared/text-search";
import { useTranslation } from "react-i18next";
import { cn } from "shanty-ui";

import type { TextMatch } from "@/routes/project/-components/editor/find-in-node";
import type {
	SearchedDocument,
	SearchResults,
} from "@/routes/project/-hooks/search-files";
import type { Search } from "@/routes/project/-hooks/use-search";
import { useActiveBookStore } from "@/stores/active-book";
import { useActiveDocumentStore } from "@/stores/active-document";
import { useEditorSelectionStore } from "@/stores/editor-selection";
import { useSearchStore } from "@/stores/search";

// Extraits affichés : au total, et par document d'un projet.
const MAX_ROWS = 300;
const MAX_DOCUMENT_ROWS = 50;

type Row = {
	id: string;
	query: SearchQuery;
	document: SearchedDocument;
	/** null : résultat dans le titre. */
	match: TextMatch | null;
	excerpt: Excerpt;
};

type Group = { document: SearchedDocument; count: number; rows: Row[] };

function groupRows(
	{ query, found }: SearchResults,
	maxDocumentRows: number,
): Group[] {
	let left = MAX_ROWS;
	return found.map(({ document, titleRanges, matches }) => {
		const limit = Math.min(left, maxDocumentRows);
		const { filePath, title } = document;
		const titleRows = titleRanges.slice(0, limit).map((range) => ({
			id: `${filePath}:title:${range.start}`,
			query,
			document,
			match: null,
			excerpt: excerptOf(title, range, []),
		}));
		const textRows = matches
			.slice(0, limit - titleRows.length)
			.map((match) => ({
				id: `${filePath}:${match.from}`,
				query,
				document,
				match,
				excerpt: excerptOf(match.text, match.range, hiddenRanges(match.text)),
			}));
		const rows = [...titleRows, ...textRows];
		left -= rows.length;
		return { document, count: titleRanges.length + matches.length, rows };
	});
}

const RESULT = "[data-search-result]";

/** Donne le focus au premier résultat affiché, s'il y en a un. */
function focusFirstResult(panel: HTMLElement | null): void {
	panel?.querySelector<HTMLElement>(RESULT)?.focus();
}

/** Résultats par document. onLeave : flèche haut depuis le premier. */
function SearchResultList({
	search: { documents, results, isPending },
	onLeave,
}: {
	search: Search;
	onLeave: () => void;
}) {
	const { t, i18n } = useTranslation();
	const scope = useSearchStore((state) => state.scope);
	const list = useRef<HTMLDivElement>(null);
	/** Seul résultat atteint par Tab ; les flèches mènent aux autres. */
	const [tabStop, setTabStop] = useState<string | null>(null);

	const maxDocumentRows = scope === "document" ? MAX_ROWS : MAX_DOCUMENT_ROWS;
	const groups = useMemo(
		() => (results ? groupRows(results, maxDocumentRows) : []),
		[results, maxDocumentRows],
	);
	const rows = groups.flatMap((group) => group.rows);
	const total = groups.reduce((sum, { count }) => sum + count, 0);
	const currentTabStop = rows.some(({ id }) => id === tabStop)
		? tabStop
		: rows[0]?.id;

	function moveFocus(event: React.KeyboardEvent): void {
		const buttons = Array.from(
			list.current?.querySelectorAll<HTMLElement>(RESULT) ?? [],
		);
		const index = buttons.indexOf(event.target as HTMLElement);
		const next = {
			ArrowDown: index + 1,
			ArrowUp: index - 1,
			Home: 0,
			End: buttons.length - 1,
		}[event.key];
		if (next === undefined || index === -1) return;
		event.preventDefault();
		if (next < 0) onLeave();
		else buttons[next]?.focus();
	}

	function status(): string {
		if (scope === "document" && documents.length === 0) {
			return t("project.search.noDocument");
		}
		if (isPending) return t("project.search.pending");
		if (!results) return "";
		if (total === 0) return t("project.search.noResult");
		const summary = t("project.search.results", { count: total });
		return scope === "document"
			? summary
			: t("project.search.summary", {
					results: summary,
					documents: t("project.search.documents", { count: groups.length }),
				});
	}

	return (
		<div className="space-y-4 text-sm">
			<div>
				<p role="status" className="font-semibold">
					{status()}
				</p>
				{rows.length < total && (
					<p className="text-xs">
						{t("project.search.limited", { count: rows.length })}
					</p>
				)}
			</div>
			{results && results.unreadable.length > 0 && (
				<div className="text-xs">
					<p>{t("project.search.unreadable")}</p>
					<ul className="list-disc pl-4">
						{results.unreadable.map(({ filePath, title }) => (
							<li key={filePath} className="wrap-anywhere">
								{title}
							</li>
						))}
					</ul>
				</div>
			)}
			{/* biome-ignore lint/a11y/noStaticElementInteractions: flèches entre les boutons */}
			<div ref={list} className="space-y-4" onKeyDown={moveFocus}>
				{groups.map(({ document, count, rows }) => (
					<section key={document.filePath}>
						<h3 className="wrap-anywhere flex gap-x-2 font-semibold">
							<span className="min-w-0 flex-1">{document.title}</span>
							<span className="tabular-nums">
								{new Intl.NumberFormat(i18n.language).format(count)}
							</span>
						</h3>
						<p className="wrap-anywhere text-xs">
							{document.location.join(" › ")}
						</p>
						<ul className="mt-1 space-y-1">
							{rows.map((row) => (
								<li key={row.id}>
									<Result
										row={row}
										isTabStop={row.id === currentTabStop}
										onFocus={() => setTabStop(row.id)}
									/>
								</li>
							))}
						</ul>
						{rows.length > 0 && rows.length < count && (
							<p className="mt-1 text-xs">
								{t("project.search.more", { count: count - rows.length })}
							</p>
						)}
					</section>
				))}
			</div>
		</div>
	);
}

/** Extrait, qui ouvre le document à cet endroit. */
function Result({
	row: { query, document, match, excerpt },
	isTabStop,
	onFocus,
}: {
	row: Row;
	isTabStop: boolean;
	onFocus: () => void;
}) {
	const { t } = useTranslation();
	const button = useRef<HTMLButtonElement>(null);
	const isActive = useActiveDocumentStore(
		(state) => state.activeDocument === document.filePath,
	);
	const isSelected = useEditorSelectionStore(
		({ from, to }) => match?.from === from && match.to === to,
	);
	const isCurrent = isActive && isSelected;

	useEffect(() => {
		if (isCurrent) button.current?.scrollIntoView({ block: "nearest" });
	}, [isCurrent]);

	function open(): void {
		if (document.book !== null) {
			useActiveBookStore.getState().setActiveBook(document.book);
		}
		useActiveDocumentStore.getState().openAt(document.filePath, {
			query,
			match,
			shouldFocus: true,
		});
	}

	return (
		<button
			ref={button}
			type="button"
			data-search-result
			aria-current={isCurrent}
			tabIndex={isTabStop ? 0 : -1}
			className={cn(
				"wrap-anywhere w-full scroll-mt-28 scroll-mb-4 rounded-sm px-2 py-1 text-left text-xs",
				"hover:bg-background focus-visible:outline-2 focus-visible:outline-primary",
				isCurrent && "bg-background outline outline-border",
			)}
			onFocus={onFocus}
			onClick={open}
		>
			{match === null && `${t("project.search.inTitle")} `}
			{excerpt.before}
			<mark className="bg-warning/60 text-inherit">{excerpt.match}</mark>
			{excerpt.after}
		</button>
	);
}

export { focusFirstResult, SearchResultList };
