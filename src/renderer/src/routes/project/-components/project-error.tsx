import type { ProjectFsErrorCode } from "@shared/project-fs-error";
import { Link } from "@tanstack/react-router";
import { useTranslation } from "react-i18next";
import { Button } from "shanty-ui";

/** Remplace l'éditeur quand le projet n'a pas pu être ouvert. */
function ProjectError({ code }: { code: ProjectFsErrorCode }) {
	const { t } = useTranslation();

	return (
		<div
			role="alert"
			className="flex h-full flex-col items-center justify-center gap-y-4 p-12 text-center"
		>
			<p className="text-2xl">{t("project.openFailed")}</p>
			<p>{t(`project.fsErrors.${code}`)}</p>
			<Button variant="outlined" render={<Link to="/home" />}>
				{t("project.closeProject")}
			</Button>
		</div>
	);
}

export { ProjectError };
