import { useTranslation } from "react-i18next";
import { Dialog } from "shanty-ui";

import { useSettingsDialogStore } from "@/stores/settings-dialog";

function SettingsDialog() {
	const opened = useSettingsDialogStore((state) => state.opened);
	const setOpened = useSettingsDialogStore((state) => state.setOpened);
	const { t } = useTranslation();

	return (
		<Dialog open={opened} onOpenChange={setOpened}>
			<Dialog.Popup>
				<Dialog.Header title={t("settings.title")} />
			</Dialog.Popup>
		</Dialog>
	);
}

export { SettingsDialog };
