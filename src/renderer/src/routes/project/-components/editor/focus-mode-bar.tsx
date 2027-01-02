import { useEffect, useState } from "react";

import { useTranslation } from "react-i18next";
import { Button } from "shanty-ui";

import { MAX_DELAY_MS } from "@/routes/project/-hooks/auto-save";
import { useFocusModeStore } from "@/stores/focus-mode";
import { useHasUnsaved } from "@/stores/open-documents";

// Au-delà, l'enregistrement automatique a échoué ou attend une réponse.
const UNSAVED_DELAY_MS = MAX_DELAY_MS + 5_000;

/** En mode concentration, remplace la barre d'outils : comment en sortir. */
function FocusModeBar() {
	const { t } = useTranslation();
	const setEnabled = useFocusModeStore((state) => state.setEnabled);
	const isLate = useIsUnsavedForLong();

	return (
		<div
			data-focus-mode-bar
			className="flex w-full shrink-0 items-center justify-end gap-x-4 px-6 py-2 text-xs"
		>
			<p role="status" className="text-destructive">
				{isLate && t("project.editor.unsaved")}
			</p>
			<Button size="sm" variant="ghost" onClick={() => setEnabled(false)}>
				{t("project.editor.leaveFocusMode")}
			</Button>
		</div>
	);
}

/**
 * Le toast d'un échec disparaît, et la marque « * » est masquée : sans ce
 * rappel, on pourrait écrire longtemps sans savoir que rien n'est enregistré.
 */
function useIsUnsavedForLong(): boolean {
	const hasUnsaved = useHasUnsaved();
	const [isLate, setIsLate] = useState(false);

	useEffect(() => {
		if (!hasUnsaved) return;
		const timer = setTimeout(() => setIsLate(true), UNSAVED_DELAY_MS);
		return () => {
			clearTimeout(timer);
			setIsLate(false);
		};
	}, [hasUnsaved]);

	return isLate;
}

export { FocusModeBar };
