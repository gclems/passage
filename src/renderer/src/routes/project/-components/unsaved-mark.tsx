import { useTranslation } from "react-i18next";

import { useIsUnsaved } from "@/stores/open-documents";

/** « * » à placer après le nom d'un document, s'il n'est pas enregistré. */
function UnsavedMark({ path }: { path: string }) {
	const { t } = useTranslation();
	const unsaved = useIsUnsaved(path);

	if (!unsaved) return null;
	return <span title={t("project.unsaved")}> *</span>;
}

export { UnsavedMark };
