import { useTranslation } from "react-i18next";
import { AlertDialog, Button } from "shanty-ui";

/** Confirmation d'une suppression, avec la liste de ce qui sera supprimé. */
function DeleteDialog({
	title,
	description,
	entries = [],
	confirmLabel,
	onConfirm,
	onClose,
}: {
	title: string;
	description: string;
	/** id : unique, deux documents peuvent avoir le même titre. */
	entries?: { id: string; label: string }[];
	confirmLabel: string;
	onConfirm: () => void;
	onClose: () => void;
}) {
	const { t } = useTranslation();

	return (
		<AlertDialog
			open
			onOpenChange={(open) => {
				if (!open) onClose();
			}}
		>
			<AlertDialog.Popup>
				<AlertDialog.Title>{title}</AlertDialog.Title>
				<AlertDialog.Body>
					<p>{description}</p>
					{entries.length > 0 && (
						<ul className="mt-2 max-h-60 list-disc overflow-auto pl-6">
							{entries.map(({ id, label }) => (
								<li key={id}>{label}</li>
							))}
						</ul>
					)}
				</AlertDialog.Body>
				<AlertDialog.Footer>
					<AlertDialog.CloseButton>
						{t("common.cancel")}
					</AlertDialog.CloseButton>
					<Button color="destructive" onClick={onConfirm}>
						{confirmLabel}
					</Button>
				</AlertDialog.Footer>
			</AlertDialog.Popup>
		</AlertDialog>
	);
}

export { DeleteDialog };
