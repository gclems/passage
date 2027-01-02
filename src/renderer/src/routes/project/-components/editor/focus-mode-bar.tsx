import { useEffect, useState } from "react";

import { useTranslation } from "react-i18next";
import { Button } from "shanty-ui";

import { watchLateSaves } from "@/routes/project/-hooks/late-saves";
import { useFocusModeStore } from "@/stores/focus-mode";

/** En mode concentration, remplace la barre d'outils : comment en sortir. */
function FocusModeBar() {
	const { t } = useTranslation();
	const setEnabled = useFocusModeStore((state) => state.setEnabled);

	// Le toast d'un échec disparaît, et la marque « * » est masquée : sans ce
	// rappel, on pourrait écrire longtemps sans savoir que rien n'est enregistré.
	const [isLate, setIsLate] = useState(false);
	useEffect(() => watchLateSaves(setIsLate), []);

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

export { FocusModeBar };
