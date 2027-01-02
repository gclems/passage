import type {
	Block,
	Inline,
	MetaValue,
	PandocDocument,
} from "@shared/pandoc-document";

import type { ExportFormat } from "@/routes/project/-hooks/export-book";

type Heading = { id: string; level: number; title: string };

type Note = { number: number; blocks: Block[] };

/** Feuille de Word ou page d'une liseuse, de hauteur libre. */
type Page = { blocks: Block[]; notes: Note[] };

type Preview = {
	title: string;
	authors: string[];
	language: string;
	/** La première porte en tête le titre et les auteurs du tome. */
	pages: Page[];
	headings: Heading[];
	/** Numéro de chaque appel de note. */
	noteNumbers: ReadonlyMap<Inline, number>;
};

/** Titres qui commencent une page dans Word (scripts/build-reference-docx.mjs). */
const DOCX_PAGE_LEVEL = 2;

/**
 * Répartit le document donné à Pandoc en pages, comme le fichier exporté : Word
 * en change aux titres de niveau 1 et 2, et y met les notes à la suite ; un EPUB
 * a une page de titre, puis une page par titre, avec ses propres notes.
 */
function paginate(document: PandocDocument, format: ExportFormat): Preview {
	const pages: Page[] = [{ blocks: [], notes: [] }];
	const headings: Heading[] = [];
	const noteNumbers = new Map<Inline, number>();
	let lastNumber = 0;

	const addNotes = (inlines: Inline[], page: Page): void => {
		for (const inline of inlines) {
			if (inline.t === "Note") {
				lastNumber++;
				noteNumbers.set(inline, lastNumber);
				page.notes.push({ number: lastNumber, blocks: inline.c });
			} else if (
				inline.t === "Emph" ||
				inline.t === "Strong" ||
				inline.t === "SmallCaps"
			) {
				addNotes(inline.c, page);
			}
		}
	};
	const visit = (block: Block, page: Page): void => {
		if (block.t === "Para") addNotes(block.c, page);
		else if (block.t === "BlockQuote") {
			for (const child of block.c) visit(child, page);
		}
	};

	for (const block of document.blocks) {
		const isPageStart =
			block.t === "Header" &&
			(format === "epub" || block.c[0] <= DOCX_PAGE_LEVEL);
		if (isPageStart || (format === "epub" && pages.length === 1)) {
			pages.push({ blocks: [], notes: [] });
			if (format === "epub") lastNumber = 0;
		}
		if (block.t === "Header") {
			const [level, [id], inlines] = block.c;
			headings.push({ id, level, title: inlineText(inlines) });
		}
		const page = pages[pages.length - 1];
		page.blocks.push(block);
		visit(block, page);
	}

	const { title, author, lang } = document.meta;
	return {
		title: metaText(title),
		authors: author?.t === "MetaList" ? author.c.map(metaText) : [],
		language: metaText(lang),
		pages,
		headings,
		noteNumbers,
	};
}

function inlineText(inlines: Inline[]): string {
	return inlines
		.map((inline) => {
			if (inline.t === "Str") return inline.c;
			if (inline.t === "Space" || inline.t === "LineBreak") return " ";
			return inline.t === "Note" ? "" : inlineText(inline.c);
		})
		.join("");
}

function metaText(value: MetaValue | undefined): string {
	if (value?.t === "MetaInlines") return inlineText(value.c);
	return value?.t === "MetaString" ? value.c : "";
}

export type { Heading, Page, Preview };
export { paginate };
