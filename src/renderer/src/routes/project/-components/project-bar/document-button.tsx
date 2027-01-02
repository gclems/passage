import { Alert02Icon } from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";
import { useTranslation } from "react-i18next";
import { cn } from "shanty-ui";

import type { TitleButtonProps } from "@/routes/project/-components/project-bar/editable-title";
import { UnsavedMark } from "@/routes/project/-components/unsaved-mark";
import { useActiveDocumentStore } from "@/stores/active-document";

/** Titre d'un document, qui l'ouvre dans l'éditeur. */
function DocumentButton({
	path,
	title,
	missing = false,
	buttonProps,
}: {
	path: string;
	title: string;
	missing?: boolean;
	buttonProps?: TitleButtonProps;
}) {
	const isActive = useActiveDocumentStore(
		(state) => state.activeDocument === path,
	);
	const setActiveDocument = useActiveDocumentStore(
		(state) => state.setActiveDocument,
	);

	return (
		<button
			type="button"
			className={cn(
				"flex min-w-0 flex-1 items-center gap-x-1 self-stretch px-2 text-left",
				isActive && "font-semibold",
			)}
			data-path={path}
			aria-current={isActive}
			disabled={missing}
			onClick={() => setActiveDocument(path)}
			{...buttonProps}
		>
			<span className={cn("truncate", missing && "line-through opacity-70")}>
				{title}
			</span>
			<UnsavedMark path={path} />
			{missing && <MissingMark />}
		</button>
	);
}

/** Signale un document ou un tome listé qui n'existe pas sur le disque. */
function MissingMark({ label }: { label?: string }) {
	const { t } = useTranslation();
	const text = label ?? t("project.structure.missing");

	return (
		<span
			role="img"
			aria-label={text}
			title={text}
			className="shrink-0 text-destructive"
		>
			<HugeiconsIcon icon={Alert02Icon} size={16} />
		</span>
	);
}

export { DocumentButton, MissingMark };
