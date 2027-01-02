import { useTranslation } from "react-i18next";

import type {
	CountedFile,
	FileCounts,
} from "@/routes/project/-hooks/count-files";
import { useWords } from "@/routes/project/-hooks/use-counts";

/** Ligne d'une liste du panneau, plus foncée quand son document est affiché. */
export const ROW_CLASS =
	"group flex min-h-[28px] items-center rounded-md hover:bg-foreground/5 has-aria-[current=true]:bg-foreground/10";

/** Fin d'une ligne : children, que son menu remplace au survol et au clavier. */
function RowEnd({
	menu,
	children,
}: {
	menu: React.ReactNode;
	children?: React.ReactNode;
}) {
	return (
		<span className="grid shrink-0 items-center justify-items-end *:[grid-area:1/1]">
			<span className="px-1.5 font-normal text-foreground/95 text-xs group-hover:invisible group-focus-visible:invisible group-has-data-popup-open:invisible group-has-focus-visible:invisible">
				{children}
			</span>
			<span className="opacity-0 group-hover:opacity-100 group-focus-visible:opacity-100 group-has-data-popup-open:opacity-100 group-has-focus-visible:opacity-100">
				{menu}
			</span>
		</span>
	);
}

/** Nombre de mots, « – » s'il n'y en a pas. null, à compter : rien. */
function WordCount({ words }: { words: number | null }) {
	const { t, i18n } = useTranslation();

	if (words === null) return null;
	return (
		<>
			<span aria-hidden className="tabular-nums">
				{words === 0 ? "–" : words.toLocaleString(i18n.language)}
			</span>
			<span className="sr-only">
				{t("project.panel.words", { count: words })}
			</span>
		</>
	);
}

/** Mots de documents, recomptés sans refaire le rendu de leur ligne. */
function DocumentWords({
	files,
	fileCounts,
}: {
	files: CountedFile[];
	fileCounts: FileCounts;
}) {
	return <WordCount words={useWords(files, fileCounts)} />;
}

export { DocumentWords, RowEnd, WordCount };
