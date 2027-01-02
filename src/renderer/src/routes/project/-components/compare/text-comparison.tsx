import { useEffect, useRef, useState } from "react";

import type { DocumentComparison } from "@shared/compare-documents";
import type { Row } from "@shared/text-diff";
import { useTranslation } from "react-i18next";
import { Button } from "shanty-ui";

import {
	AddedMark,
	type ChangeNames,
	ComparedRow,
	RemovedMark,
} from "@/routes/project/-components/compare/compared-row";
import { FieldChanges } from "@/routes/project/-components/compare/field-changes";
import {
	foldRows,
	type Part,
} from "@/routes/project/-components/compare/fold-rows";
import { useTextSettingsStore } from "@/stores/text-settings";

/**
 * Montre ce qui a changé entre deux textes, sans rien pouvoir y modifier.
 * compare : calcul à faire, refait quand la fonction change (à mémoïser).
 */
function TextComparison({
	compare,
	names,
}: {
	compare: () => DocumentComparison;
	names: ChangeNames;
}) {
	const { t } = useTranslation();
	const [result, setResult] = useState<DocumentComparison | "failed" | null>(
		null,
	);

	useEffect(() => {
		// Après l'affichage du message : un très long texte prend un instant.
		const timer = setTimeout(() => {
			try {
				setResult(compare());
			} catch (error) {
				console.error(error);
				setResult("failed");
			}
		}, 20);
		return () => clearTimeout(timer);
	}, [compare]);

	if (result === null)
		return <p role="status">{t("project.compare.running")}</p>;
	if (result === "failed") {
		return <p role="alert">{t("project.compare.failed")}</p>;
	}
	return <ComparisonView comparison={result} names={names} />;
}

function ComparisonView({
	comparison,
	names,
}: {
	comparison: DocumentComparison;
	names: ChangeNames;
}) {
	const { t } = useTranslation();
	const language = useTextSettingsStore((state) => state.language);
	const container = useRef<HTMLElement>(null);
	const { rows, fields, hasOtherFields, isOnlyWrittenDifferently } = comparison;
	const [{ parts, source }, setParts] = useState(() => ({
		parts: foldRows(rows),
		source: rows,
	}));
	/** Changement atteint avec les boutons, null avant le premier. */
	const [current, setCurrent] = useState<number | null>(null);
	if (source !== rows) {
		// Le texte a changé pendant la lecture : les numéros aussi.
		setParts({ parts: foldRows(rows), source: rows });
		setCurrent(null);
	}
	const total = rows.filter(({ kind }) => kind !== "same").length;

	function goTo(change: number): void {
		setCurrent(change);
		container.current
			?.querySelector(`[data-change="${change}"]`)
			?.scrollIntoView({ block: "start" });
	}

	return (
		<div className="flex min-h-0 flex-1 flex-col gap-y-2">
			<div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 text-xs">
				<p className="flex flex-wrap items-center gap-x-3">
					<RemovedMark>{names.removed}</RemovedMark>
					<AddedMark>{names.added}</AddedMark>
				</p>
				{total > 0 && (
					<div className="flex items-center gap-x-2">
						<p role="status">
							{current === null
								? t("project.compare.count", { count: total })
								: t("project.compare.position", {
										position: current + 1,
										total,
									})}
						</p>
						{/* Toujours actifs : désactivé, un bouton perdrait le focus. */}
						<Button
							size="sm"
							variant="outlined"
							color="primary"
							onClick={() => goTo(((current ?? 0) - 1 + total) % total)}
						>
							{t("project.compare.previous")}
						</Button>
						<Button
							size="sm"
							variant="outlined"
							color="primary"
							onClick={() => goTo(current === null ? 0 : (current + 1) % total)}
						>
							{t("project.compare.next")}
						</Button>
					</div>
				)}
			</div>
			{/* Atteignable avec Tab, pour faire défiler au clavier. */}
			<section
				ref={container}
				aria-label={t("project.compare.region")}
				// biome-ignore lint/a11y/noNoninteractiveTabindex: zone qui défile
				tabIndex={0}
				className="min-h-0 flex-1 space-y-4 overflow-auto border border-border bg-paper px-6 py-5 text-paper-foreground outline-transparent focus-visible:outline-2 focus-visible:outline-primary"
			>
				<FieldChanges
					fields={fields}
					hasOtherFields={hasOtherFields}
					names={names}
				/>
				{rows.some(
					(row) => row.kind === "changed" && row.changes.includes("typography"),
				) && <p className="text-xs">{t("project.compare.typographyHint")}</p>}
				{rows.some(
					(row) => row.kind === "changed" && row.changes.includes("quote"),
				) && <p className="text-xs">{t("project.compare.quoteHint")}</p>}
				{total === 0 && (
					<p role="status">
						{isOnlyWrittenDifferently
							? t("project.compare.onlyWrittenDifferently")
							: t("project.compare.same")}
					</p>
				)}
				<div
					lang={language ?? undefined}
					className="select-text space-y-[1em] font-editor text-[16px] leading-[1.7]"
				>
					{parts.map((part, index) => (
						<ComparedPart
							// biome-ignore lint/suspicious/noArrayIndexKey: liste figée, refaite en entier
							key={index}
							part={part}
							names={names}
							isCurrent={part.kind === "row" && part.change === current}
						/>
					))}
				</div>
			</section>
		</div>
	);
}

function ComparedPart({
	part,
	names,
	isCurrent,
}: {
	part: Part;
	names: ChangeNames;
	isCurrent: boolean;
}) {
	return part.kind === "fold" ? (
		<FoldedRows rows={part.rows} names={names} />
	) : (
		<ComparedRow
			row={part.row}
			change={part.change}
			names={names}
			isCurrent={part.change !== null && isCurrent}
		/>
	);
}

function FoldedRows({ rows, names }: { rows: Row[]; names: ChangeNames }) {
	const { t, i18n } = useTranslation();
	const [isOpen, setOpen] = useState(false);

	return (
		<>
			<button
				type="button"
				lang={i18n.language}
				aria-expanded={isOpen}
				className="w-full select-none border-border border-y border-dashed py-1 text-center font-sans text-xs hover:bg-primary/10"
				onClick={() => setOpen(!isOpen)}
			>
				{isOpen
					? t("project.compare.fold", { count: rows.length })
					: t("project.compare.unfold", { count: rows.length })}
			</button>
			{isOpen &&
				rows.map((row, index) => (
					<ComparedRow
						// biome-ignore lint/suspicious/noArrayIndexKey: liste figée
						key={index}
						row={row}
						change={null}
						names={names}
						isCurrent={false}
					/>
				))}
		</>
	);
}

export { TextComparison };
