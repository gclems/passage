import { useEffect, useRef, useState } from "react";

import { useTranslation } from "react-i18next";
import { Button, Dialog } from "shanty-ui";

import { formatDate } from "@/routes/project/-components/versions/format-date";
import {
	type Problem,
	ProblemMessage,
} from "@/routes/project/-components/versions/problem";
import { VersionView } from "@/routes/project/-components/versions/version-view";
import { useVersionsDialogStore } from "@/stores/versions-dialog";

type Page = Extract<
	Awaited<ReturnType<Window["api"]["versions"]["list"]>>,
	{ status: "done" }
>;
export type Version = Page["versions"][number];

/** Versions déjà lues, et de quoi lire la suite. */
export type VersionPages = {
	versions: Version[];
	hasMore: boolean;
	isLoading: boolean;
	problem: Problem | null;
	onLoadMore: () => void;
};

/** Liste des versions, ou contenu de celle qui est ouverte. */
function VersionHistory() {
	const [page, setPage] = useState<Omit<Page, "status"> | null>(null);
	const [isLoading, setLoading] = useState(false);
	const [problem, setProblem] = useState<Problem | null>(null);
	const [opened, setOpened] = useState<Version | null>(null);
	const isMounted = useRef(true);

	async function load(previous: Version[]): Promise<void> {
		setLoading(true);
		setProblem(null);
		const result = await window.api.versions
			.list(previous.at(-1)?.id ?? null)
			.catch((error) => {
				console.error(error);
				return { status: "error", code: "unknown" } as const;
			});
		if (!isMounted.current) return;
		setLoading(false);
		if (result.status === "error") {
			setProblem(result);
			return;
		}
		setPage({
			versions: [...previous, ...result.versions],
			hasMore: result.hasMore,
		});
	}

	// biome-ignore lint/correctness/useExhaustiveDependencies: à l'ouverture seulement
	useEffect(() => {
		isMounted.current = true;
		load([]);
		return () => {
			isMounted.current = false;
		};
	}, []);

	if (opened) {
		return (
			<VersionView
				version={opened}
				pages={{
					versions: page?.versions ?? [],
					hasMore: page?.hasMore ?? false,
					isLoading,
					problem,
					onLoadMore: () => load(page?.versions ?? []),
				}}
				onBack={() => {
					setOpened(null);
					// Une restauration interrompue a pu en ajouter une.
					load([]);
				}}
			/>
		);
	}
	return (
		<VersionList
			page={page}
			isLoading={isLoading}
			problem={problem}
			onOpen={setOpened}
			onLoad={() => load(page?.versions ?? [])}
		/>
	);
}

function VersionList({
	page,
	isLoading,
	problem,
	onOpen,
	onLoad,
}: {
	page: Omit<Page, "status"> | null;
	isLoading: boolean;
	problem: Problem | null;
	onOpen: (version: Version) => void;
	/** Lit la suite, ou réessaie. */
	onLoad: () => void;
}) {
	const { t } = useTranslation();
	const isEmpty = page !== null && page.versions.length === 0;

	return (
		<>
			<Dialog.Header title={t("project.versions.history.title")} />
			<Dialog.Body>
				<div className="max-h-[60vh] space-y-4 overflow-auto">
					{isEmpty && (
						<div className="space-y-2 py-6 text-center">
							<p className="text-base">{t("project.versions.history.empty")}</p>
							<p>{t("project.versions.history.emptyHint")}</p>
						</div>
					)}
					{page && !isEmpty && (
						<ul className="divide-y divide-border">
							{page.versions.map((version) => (
								<VersionRow
									key={version.id}
									version={version}
									onOpen={() => onOpen(version)}
								/>
							))}
						</ul>
					)}
					{problem && <ProblemMessage problem={problem} />}
					{isLoading && (
						<p role="status">{t("project.versions.history.loading")}</p>
					)}
					{!isLoading && (problem !== null || page?.hasMore) && (
						<Button variant="outlined" color="primary" onClick={onLoad}>
							{problem
								? t("project.versions.retry")
								: t("project.versions.history.more")}
						</Button>
					)}
				</div>
			</Dialog.Body>
			<Dialog.Footer>
				<Dialog.CloseButton>{t("project.versions.close")}</Dialog.CloseButton>
				<Button
					color="primary"
					onClick={() => useVersionsDialogStore.getState().setView("create")}
				>
					{t("project.versions.createAction")}
				</Button>
			</Dialog.Footer>
		</>
	);
}

function VersionRow({
	version: { title, date, changes, total },
	onOpen,
}: {
	version: Version;
	onOpen: () => void;
}) {
	const { t, i18n } = useTranslation();
	const formatted = formatDate(date, i18n.language);
	const labels = changes.map(({ kind, title, deleted }) => {
		const label = t(`project.versions.history.changes.${kind}`, { title });
		return deleted
			? t("project.versions.history.deleted", { title: label })
			: label;
	});
	if (total > changes.length) {
		labels.push(
			t("project.versions.history.others", { count: total - changes.length }),
		);
	}

	return (
		<li className="flex items-center justify-between gap-x-4 py-3 pr-2">
			<div className="wrap-anywhere min-w-0 space-y-0.5">
				<p className="font-semibold">{title}</p>
				<p className="text-xs">
					<time dateTime={date}>{formatted}</time>
				</p>
				<p className="text-xs">{labels.join(", ")}</p>
			</div>
			<Button
				variant="outlined"
				color="primary"
				aria-label={t("project.versions.history.openLabel", {
					title,
					date: formatted,
				})}
				onClick={onOpen}
			>
				{t("project.versions.history.open")}
			</Button>
		</li>
	);
}

export { VersionHistory };
