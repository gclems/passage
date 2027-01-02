import { memo } from "react";

import {
	type Block,
	blockRuns,
	isInvisible,
	type Row,
	type Segment,
} from "@shared/text-diff";
import { useTranslation } from "react-i18next";
import { cn } from "shanty-ui";

/** Nom de ce qui n'est que d'un côté : « supprimé » et « ajouté », par exemple. */
export type ChangeNames = { removed: string; added: string };

const MARK = "rounded-xs box-decoration-clone";

// Barré ou souligné : se distinguent sans les couleurs.
const REMOVED = `${MARK} bg-destructive/15 line-through decoration-destructive`;
const ADDED = `${MARK} bg-success/25 underline decoration-2 decoration-success underline-offset-3`;
const TYPOGRAPHY = `${MARK} bg-warning/35 underline decoration-dotted underline-offset-3`;
const FORMAT = `${MARK} bg-info/20 underline decoration-dashed underline-offset-3`;

function RemovedMark({ children }: { children: React.ReactNode }) {
	return <del className={REMOVED}>{children}</del>;
}

function AddedMark({ children }: { children: React.ReactNode }) {
	return <ins className={ADDED}>{children}</ins>;
}

/** Un paragraphe de la comparaison, avec le nom de son changement en marge. */
const ComparedRow = memo(function ComparedRow({
	row,
	change,
	names,
	isCurrent,
}: {
	row: Row;
	change: number | null;
	names: ChangeNames;
	isCurrent: boolean;
}) {
	const { t, i18n } = useTranslation();
	const block = row.after ?? row.before;
	const label =
		row.kind === "changed"
			? row.changes
					.map((change) => t(`project.compare.changes.${change}`))
					.join(", ")
			: row.kind === "same"
				? null
				: names[row.kind];

	return (
		<div
			data-change={change ?? undefined}
			className={cn(
				"grid grid-cols-[7.5rem_minmax(0,1fr)] gap-x-4 border-l-4 pl-3",
				"scroll-mt-4",
				// Hors de l'écran, pas de mise en page : il peut y en avoir des milliers.
				"[contain-intrinsic-height:auto_3em] [content-visibility:auto]",
				isCurrent ? "border-primary" : "border-transparent",
			)}
		>
			<p
				lang={i18n.language}
				className="wrap-anywhere select-none pt-[0.5em] font-sans text-xs"
			>
				{label}
			</p>
			<Quote depth={block.quoteDepth}>
				{row.kind === "removed" && (
					<RemovedMark>
						<Content block={row.before} isChange />
					</RemovedMark>
				)}
				{row.kind === "added" && (
					<AddedMark>
						<Content block={row.after} isChange />
					</AddedMark>
				)}
				{row.kind === "same" && <Content block={row.after} />}
				{/* Un séparateur mis en citation n'a pas de texte à comparer. */}
				{row.kind === "changed" && row.segments.length === 0 && (
					<Content block={row.after} />
				)}
				{row.kind === "changed" &&
					row.segments.map((segment) => (
						<SegmentText
							key={`${segment.change}/${segment.before?.from}/${segment.after?.from}`}
							row={row}
							segment={segment}
							names={names}
						/>
					))}
			</Quote>
		</div>
	);
});

function Quote({
	depth,
	children,
}: {
	depth: number;
	children: React.ReactNode;
}) {
	const text = (
		<p className="wrap-anywhere min-w-0 whitespace-pre-wrap">{children}</p>
	);
	if (depth === 0) return text;
	return (
		<blockquote
			className="border-border border-l-2 pl-6 italic"
			style={{ marginLeft: `${Math.min(depth - 1, 4)}em` }}
		>
			{text}
		</blockquote>
	);
}

function SegmentText({
	row,
	segment,
	names,
}: {
	row: Extract<Row, { kind: "changed" }>;
	segment: Segment;
	names: ChangeNames;
}) {
	const { t } = useTranslation();
	if (segment.change === "removed") {
		return (
			<RemovedMark>
				<Spoken name={names.removed}>
					<Content block={row.before} {...segment.before} isChange />
				</Spoken>
			</RemovedMark>
		);
	}
	const content = (
		<Content
			block={row.after}
			{...segment.after}
			isChange={segment.change === "added"}
		/>
	);
	if (segment.change === "same") return content;
	if (segment.change === "added") {
		return (
			<AddedMark>
				<Spoken name={names.added}>{content}</Spoken>
			</AddedMark>
		);
	}
	const name = t(`project.compare.changes.${segment.change}`);
	return (
		<span
			title={name}
			className={segment.change === "typography" ? TYPOGRAPHY : FORMAT}
		>
			<Spoken name={name}>{content}</Spoken>
		</span>
	);
}

/** Dit aux lecteurs d'écran où commence et finit un changement. */
function Spoken({
	name,
	children,
}: {
	name: string;
	children: React.ReactNode;
}) {
	return (
		<>
			<span className="sr-only select-none">{` [${name} : `}</span>
			{children}
			<span className="sr-only select-none">{"] "}</span>
		</>
	);
}

/** isChange : ce qui ne se verrait pas est remplacé par un signe. */
function Content({
	block,
	from,
	to,
	isChange = false,
}: {
	block: Block;
	from?: number;
	to?: number;
	isChange?: boolean;
}) {
	const { t } = useTranslation();
	if (block.kind === "sceneBreak") {
		return <span className="tracking-[0.5em]">* * *</span>;
	}
	if (isChange && isInvisible(block.text.slice(from, to))) {
		return <span className="text-xs">[{t("project.compare.invisible")}]</span>;
	}
	return blockRuns(block, from, to).map(({ text, bold, italic }, index) => {
		const shown = isChange ? text.replaceAll("\n", "↵\n") : text;
		return (
			<span
				// biome-ignore lint/suspicious/noArrayIndexKey: liste figée
				key={index}
				className={cn(bold && "font-bold", italic && "italic")}
			>
				{shown}
			</span>
		);
	});
}

export { AddedMark, ComparedRow, RemovedMark };
