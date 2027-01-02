import type { TextCount } from "@shared/text-count";
import { useTranslation } from "react-i18next";

import type { FileCounts } from "@/routes/project/-hooks/count-files";
import type { Book } from "@/routes/project/-hooks/use-books";
import { useCounts } from "@/routes/project/-hooks/use-counts";
import { useSelectionCountStore } from "@/stores/selection-count";

/** Mots et signes du document et du tome affichés, et du texte sélectionné. */
function Counter({
	books,
	activeBook,
	fileCounts,
}: {
	books: Book[];
	activeBook: Book | null;
	fileCounts: FileCounts;
}) {
	const { t } = useTranslation();
	const { document, element, book } = useCounts(books, activeBook, fileCounts);
	const selection = useSelectionCountStore((state) => state.selectionCount);

	return (
		<div className="space-y-6 empty:hidden">
			{document && (
				<CountSection title={t("project.counter.document")} count={document} />
			)}
			{element && (
				<CountSection
					title={t("project.counter.element", { title: element.title })}
					count={element.count}
				/>
			)}
			{activeBook && !activeBook.invalid && (
				<CountSection
					title={t("project.counter.book", { title: activeBook.title })}
					count={book}
				/>
			)}
			{/* En dernier : apparaître ne déplace pas les autres. */}
			{selection && (
				<CountSection
					title={t("project.counter.selection")}
					count={selection}
				/>
			)}
		</div>
	);
}

/** count null : calcul en cours. */
function CountSection({
	title,
	count,
}: {
	title: string;
	count: TextCount | null;
}) {
	const { t, i18n } = useTranslation();
	const format = new Intl.NumberFormat(i18n.language);
	const rows = [
		{ label: t("project.counter.words"), value: count?.words },
		{ label: t("project.counter.characters"), value: count?.characters },
		{
			label: t("project.counter.charactersWithoutSpaces"),
			value: count?.charactersWithoutSpaces,
		},
	];

	return (
		<section>
			<h2 className="wrap-anywhere mb-1 font-semibold text-sm">{title}</h2>
			<dl className="space-y-0.5 text-xs">
				{rows.map(({ label, value }) => (
					<div key={label} className="flex justify-between gap-x-2">
						<dt>{label}</dt>
						<dd className="tabular-nums">
							{value === undefined ? "…" : format.format(value)}
						</dd>
					</div>
				))}
			</dl>
		</section>
	);
}

export { Counter };
