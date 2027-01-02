import { useCallback, useEffect, useId, useState } from "react";

import { compareDocuments } from "@shared/compare-documents";
import { useTranslation } from "react-i18next";
import { Button } from "shanty-ui";

import { TextComparison } from "@/routes/project/-components/compare/text-comparison";
import { formatDate } from "@/routes/project/-components/versions/format-date";
import {
	type Problem,
	ProblemMessage,
} from "@/routes/project/-components/versions/problem";
import type {
	Version,
	VersionPages,
} from "@/routes/project/-components/versions/version-history";
import {
	type CurrentDocument,
	readCurrentDocument,
} from "@/routes/project/-hooks/current-document";
import { useProjectTreeStore } from "@/stores/project-tree";

/** Compare un document d'une version avec son état actuel ou une autre version. */
function VersionComparison({
	path,
	version,
	pages,
	otherId,
	onSelectOther,
}: {
	path: string;
	version: Version;
	pages: VersionPages;
	/** Autre version, null pour l'état actuel. */
	otherId: string | null;
	onSelectOther: (id: string | null) => void;
}) {
	const { t, i18n } = useTranslation();
	const id = useId();
	const { versions } = pages;
	const other = versions.find(({ id }) => id === otherId) ?? null;

	return (
		<div className="flex min-h-0 flex-1 flex-col gap-y-3">
			<div className="flex flex-wrap items-center gap-x-3 gap-y-2">
				<label htmlFor={id}>{t("project.compare.with")}</label>
				<select
					id={id}
					className="min-w-0 max-w-96 flex-1 rounded-sm border border-input-border bg-input px-2 py-1.5 text-input-foreground"
					value={other?.id ?? ""}
					onChange={({ target }) => onSelectOther(target.value || null)}
				>
					<option value="">{t("project.compare.current")}</option>
					{versions
						.filter(({ id }) => id !== version.id)
						.map(({ id, title, date }) => (
							<option key={id} value={id}>
								{t("project.compare.version", {
									title,
									date: formatDate(date, i18n.language),
								})}
							</option>
						))}
				</select>
				{pages.hasMore && (
					<Button
						size="sm"
						variant="ghost"
						disabled={pages.isLoading}
						onClick={pages.onLoadMore}
					>
						{t("project.compare.loadOlder")}
					</Button>
				)}
			</div>
			{pages.problem && <ProblemMessage problem={pages.problem} />}
			<ComparedVersions
				key={other?.id ?? "current"}
				path={path}
				version={version}
				other={other}
				// La liste va de la plus récente à la plus ancienne.
				isOtherOlder={
					other !== null &&
					versions.indexOf(other) >
						versions.findIndex(({ id }) => id === version.id)
				}
			/>
		</div>
	);
}

type Contents = {
	version: string | null;
	other: string | null;
	/** L'état actuel comprend une saisie pas encore enregistrée. */
	isUnsaved: boolean;
};

async function readVersion(
	id: string,
	path: string,
): Promise<CurrentDocument | { problem: Problem }> {
	const result = await window.api.versions.readText(id, path);
	return result.status === "error"
		? { problem: result }
		: { content: result.content, isUnsaved: false };
}

/** key : une autre version recharge tout. */
function ComparedVersions({
	path,
	version,
	other,
	isOtherOlder,
}: {
	path: string;
	version: Version;
	other: Version | null;
	isOtherOlder: boolean;
}) {
	const { t } = useTranslation();
	const [contents, setContents] = useState<
		Contents | { problem: Problem } | null
	>(null);
	const otherId = other?.id ?? null;
	// L'état actuel est relu à chaque changement du projet sur le disque.
	const tree = useProjectTreeStore((state) =>
		otherId === null ? state.tree : null,
	);

	// biome-ignore lint/correctness/useExhaustiveDependencies: tree demande une nouvelle lecture
	useEffect(() => {
		let cancelled = false;
		Promise.all([
			readVersion(version.id, path),
			otherId === null ? readCurrentDocument(path) : readVersion(otherId, path),
		]).then(
			([mine, theirs]) => {
				if (cancelled) return;
				if ("problem" in mine) setContents(mine);
				else if ("problem" in theirs) setContents(theirs);
				else {
					setContents({
						version: mine.content,
						other: theirs.content,
						isUnsaved: theirs.isUnsaved,
					});
				}
			},
			(error) => {
				console.error(error);
				if (!cancelled) setContents({ problem: { code: "unknown" } });
			},
		);
		return () => {
			cancelled = true;
		};
	}, [version.id, otherId, path, tree]);

	if (!contents) return <p role="status">{t("project.compare.running")}</p>;
	if ("problem" in contents) {
		return <ProblemMessage problem={contents.problem} />;
	}

	const opened = {
		name: t("project.compare.quoted", { title: version.title }),
		content: contents.version,
	};
	const compared = {
		name: other
			? t("project.compare.quoted", { title: other.title })
			: t("project.compare.currentName"),
		content: contents.other,
	};
	const [before, after] = isOtherOlder
		? [compared, opened]
		: [opened, compared];
	return (
		<>
			<p className="wrap-anywhere text-xs">
				{t("project.compare.direction", {
					before: before.name,
					after: after.name,
				})}{" "}
				{contents.isUnsaved &&
					contents.other !== null &&
					t("project.compare.unsaved")}
			</p>
			{before.content !== null && after.content !== null ? (
				<VersionTexts
					path={path}
					before={before.content}
					after={after.content}
				/>
			) : (
				<p role="status">
					{before.content === null && after.content === null
						? t("project.compare.absent")
						: before.content === null
							? t("project.compare.created", { name: before.name })
							: other || isOtherOlder
								? t("project.compare.deleted", { name: after.name })
								: contents.isUnsaved
									? t("project.compare.deletedUnsaved")
									: t("project.compare.deletedNow")}
				</p>
			)}
		</>
	);
}

function VersionTexts({
	path,
	before,
	after,
}: {
	path: string;
	before: string;
	after: string;
}) {
	const { t } = useTranslation();
	const compare = useCallback(
		() => compareDocuments(path, before, after),
		[path, before, after],
	);
	return (
		<TextComparison
			compare={compare}
			names={{
				removed: t("project.compare.removed"),
				added: t("project.compare.added"),
			}}
		/>
	);
}

export { VersionComparison };
