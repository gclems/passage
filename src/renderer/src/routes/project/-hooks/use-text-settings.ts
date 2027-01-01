import { useEffect } from "react";

import { useTranslation } from "react-i18next";

import { useProject } from "@/routes/project/-hooks/use-project";
import { useTextSettingsStore } from "@/stores/text-settings";

/**
 * Tient à jour useTextSettingsStore, et signale au main la langue du texte :
 * celle du fichier .passage, ou celle de l'interface si elle est absente,
 * invalide ou pas encore lue.
 */
export function useTextSettings(): void {
	const project = useProject();
	const { i18n } = useTranslation();
	const language = project?.language ?? i18n.language;

	useEffect(() => {
		useTextSettingsStore.getState().setLanguage(language);
		window.api.notifyTextLanguage(language);
	}, [language]);
	useEffect(
		() => () => {
			useTextSettingsStore.getState().setLanguage(null);
			window.api.notifyTextLanguage(null);
		},
		[],
	);

	useEffect(() => {
		const { setTypography } = useTextSettingsStore.getState();
		let changed = false;
		const unsubscribe = window.api.onTypographyChange((typography) => {
			changed = true;
			setTypography(typography);
		});
		window.api.getTypography().then((typography) => {
			if (!changed) setTypography(typography);
		});
		return unsubscribe;
	}, []);
}
