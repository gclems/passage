import { useTranslation } from "react-i18next";

import type { CreateOutcome } from "@/routes/project/-hooks/versions";

type ExcludedDocument = Extract<
	CreateOutcome,
	{ status: "done" }
>["excluded"][number];

/** Ce que les versions du projet ne gardent pas, nommé par son titre. */
function ExcludedNotice({ documents }: { documents: ExcludedDocument[] }) {
	const { t } = useTranslation();

	if (documents.length === 0) return null;
	return (
		<div role="alert">
			<p>{t("project.versions.excluded")}</p>
			<ul className="mt-2 max-h-60 list-disc overflow-auto pl-6">
				{documents.map(({ path, kind, title }) => (
					<li key={path}>
						{t(`project.versions.history.changes.${kind}`, { title })}
					</li>
				))}
			</ul>
		</div>
	);
}

export type { ExcludedDocument };
export { ExcludedNotice };
