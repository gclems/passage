/** Une fenêtre de dialogue couvre la page : un raccourci agirait derrière elle. */
function isDialogOpen(): boolean {
	return (
		document.querySelector('[role="dialog"], [role="alertdialog"]') !== null
	);
}

export { isDialogOpen };
