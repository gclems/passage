/**
 * Une fenêtre de dialogue couvre la page : un raccourci agirait derrière elle.
 * Un toast a le même rôle ARIA, mais ne couvre rien.
 */
function isDialogOpen(): boolean {
	return (
		document.querySelector(
			':is([role="dialog"], [role="alertdialog"]):not([data-slot="toast"])',
		) !== null
	);
}

export { isDialogOpen };
