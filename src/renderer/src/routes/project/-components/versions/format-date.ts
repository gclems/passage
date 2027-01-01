/** Date et heure d'une version, dans la langue de l'interface. */
export function formatDate(date: string | Date, language: string): string {
	return new Date(date).toLocaleString(language, {
		dateStyle: "long",
		timeStyle: "short",
	});
}
