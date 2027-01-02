import { Children, memo, type ReactNode } from "react";

import type { Block, Inline } from "@shared/pandoc-document";

import type {
	Page,
	Preview,
} from "@/routes/project/-components/preview/paginate";
import type { ExportFormat } from "@/routes/project/-hooks/export-book";

import "./preview-docx.css";
import "./preview-epub.css";
import "./preview-pages.css";

/** Identifiant, dans la page, du titre du tome. */
const TITLE_ID = "preview-title";

/** Identifiant, dans la page, d'un titre du document. */
function headingId(id: string): string {
	return `preview-${id}`;
}

type NoteNumbers = Preview["noteNumbers"];

/** Pages d'un tome. Rien n'y est du HTML : le texte reste du texte. */
const PreviewPages = memo(function PreviewPages({
	preview: { title, authors, language, pages, noteNumbers },
	format,
}: {
	preview: Preview;
	format: ExportFormat;
}) {
	const [firstPage, ...otherPages] = pages;
	const bookTitle = (
		<header>
			<h1 id={TITLE_ID} tabIndex={-1} className="preview-title">
				{title}
			</h1>
			{Children.toArray(authors.map(renderAuthor))}
		</header>
	);

	return (
		// Langue du texte, pour la césure et les lecteurs d'écran.
		<article className={`preview preview-${format}`} lang={language}>
			{renderPage(firstPage, noteNumbers, bookTitle)}
			{Children.toArray(
				otherPages.map((page) => renderPage(page, noteNumbers)),
			)}
		</article>
	);
});

function renderAuthor(author: string): ReactNode {
	return <p className="preview-author">{author}</p>;
}

function renderPage(
	{ blocks, notes }: Page,
	noteNumbers: NoteNumbers,
	header?: ReactNode,
): ReactNode {
	return (
		<section className="preview-page">
			<div className="preview-text">
				{header}
				{renderBlocks(blocks, noteNumbers)}
			</div>
			{notes.length > 0 && (
				<footer className="preview-notes">
					{notes.map(({ number, blocks }) => (
						<div key={number} className="preview-note">
							<sup>{number}</sup>
							<div>{renderBlocks(blocks, noteNumbers)}</div>
						</div>
					))}
				</footer>
			)}
		</section>
	);
}

function renderBlocks(blocks: Block[], noteNumbers: NoteNumbers): ReactNode {
	return Children.toArray(
		blocks.map((block) => renderBlock(block, noteNumbers)),
	);
}

function renderBlock(block: Block, noteNumbers: NoteNumbers): ReactNode {
	switch (block.t) {
		case "Para":
			return <p>{renderInlines(block.c, noteNumbers)}</p>;
		case "Header": {
			const [level, [id], inlines] = block.c;
			const Heading = `h${level}` as "h1";
			return (
				// Reçoit le focus depuis le sommaire.
				<Heading id={headingId(id)} tabIndex={-1}>
					{renderInlines(inlines, noteNumbers)}
				</Heading>
			);
		}
		case "BlockQuote":
			return <blockquote>{renderBlocks(block.c, noteNumbers)}</blockquote>;
		case "HorizontalRule":
			return <hr />;
		case "Div":
			// L'export n'en fait que pour le séparateur de scène de Word.
			return (
				<div className="preview-scene-break">
					{renderBlocks(block.c[1], noteNumbers)}
				</div>
			);
	}
}

function renderInlines(inlines: Inline[], noteNumbers: NoteNumbers): ReactNode {
	const nodes: ReactNode[] = [];
	// Pandoc sépare chaque mot : réunis, ils ne font qu'un nœud de texte.
	let text = "";
	const flush = (): void => {
		if (text !== "") nodes.push(text);
		text = "";
	};
	for (const inline of inlines) {
		if (inline.t === "Str") {
			text += inline.c;
			continue;
		}
		if (inline.t === "Space") {
			text += " ";
			continue;
		}
		flush();
		nodes.push(renderInline(inline, noteNumbers));
	}
	flush();
	return Children.toArray(nodes);
}

function renderInline(
	inline: Exclude<Inline, { t: "Str" | "Space" }>,
	noteNumbers: NoteNumbers,
): ReactNode {
	switch (inline.t) {
		case "LineBreak":
			return <br />;
		case "Emph":
			return <em>{renderInlines(inline.c, noteNumbers)}</em>;
		case "Strong":
			return <strong>{renderInlines(inline.c, noteNumbers)}</strong>;
		case "SmallCaps":
			return (
				<span className="preview-small-caps">
					{renderInlines(inline.c, noteNumbers)}
				</span>
			);
		case "Note":
			return <sup>{noteNumbers.get(inline)}</sup>;
	}
}

export { headingId, PreviewPages, TITLE_ID };
