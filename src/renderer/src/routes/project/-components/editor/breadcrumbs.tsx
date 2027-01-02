import { useTranslation } from "react-i18next";

import type { Crumb } from "@/routes/project/-components/editor/list-crumbs";
import { UnsavedMark } from "@/routes/project/-components/unsaved-mark";

function Breadcrumbs({ crumbs }: { crumbs: Crumb[] }) {
	const { t } = useTranslation();

	return (
		<nav aria-label={t("project.editor.breadcrumb")}>
			<ol className="wrap-anywhere text-xs">
				{crumbs.map(({ path, title }, index) => {
					const isLast = index === crumbs.length - 1;
					return (
						<li
							key={path}
							className="inline"
							aria-current={isLast ? "page" : undefined}
						>
							{title}
							<UnsavedMark path={path} />
							{!isLast && <span aria-hidden> &gt; </span>}
						</li>
					);
				})}
			</ol>
		</nav>
	);
}

export { Breadcrumbs };
