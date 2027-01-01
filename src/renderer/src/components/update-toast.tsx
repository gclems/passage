import { useEffect } from "react";

import { useTranslation } from "react-i18next";
import { Button, Toast } from "shanty-ui";

type UpdateNotice = NonNullable<
	Awaited<ReturnType<typeof window.api.updater.getNotice>>
>;

const TOAST_ID = "update";

function UpdateTitle({ notice }: { notice: UpdateNotice }) {
	const { t } = useTranslation();
	const { version, action } = notice;
	return t(action === "restart" ? "update.ready" : "update.available", {
		version,
	});
}

function UpdateActions({
	notice: { action },
	onLater,
}: {
	notice: UpdateNotice;
	onLater: () => void;
}) {
	const { t } = useTranslation();
	const isReady = action === "restart";

	// Rendu dans un <p> : seulement des éléments en ligne. Le toast reste affiché
	// après « Redémarrer », au cas où la fermeture serait annulée.
	return (
		<>
			{t(isReady ? "update.readyDetail" : "update.availableDetail")}
			<span className="mt-3 flex gap-2">
				<Button
					size="sm"
					color="primary"
					onClick={() => {
						if (isReady) {
							window.api.updater.restart();
							return;
						}
						window.api.updater.openReleasePage();
						onLater();
					}}
				>
					{t(isReady ? "update.restart" : "update.openPage")}
				</Button>
				<Button size="sm" variant="ghost" onClick={onLater}>
					{t("update.later")}
				</Button>
			</span>
		</>
	);
}

/** Signale une nouvelle version, sans interrompre l'écriture. */
function UpdateToast() {
	const { add, close } = Toast.useToastManager();

	useEffect(() => {
		const show = (notice: UpdateNotice | null): void => {
			if (!notice) {
				close(TOAST_ID);
				return;
			}
			add({
				id: TOAST_ID,
				title: <UpdateTitle notice={notice} />,
				description: (
					<UpdateActions notice={notice} onLater={() => close(TOAST_ID)} />
				),
				timeout: 0,
				// La croix du toast vaut « Plus tard ».
				onClose: window.api.updater.postpone,
			});
		};
		// On s'abonne avant de lire l'avis en cours, pour n'en rater aucun.
		const unsubscribe = window.api.updater.onNotice(show);
		window.api.updater.getNotice().then((notice) => {
			if (notice) show(notice);
		});
		return unsubscribe;
	}, [add, close]);

	return null;
}

export { UpdateToast };
