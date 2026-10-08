/** Projet de l'historique des projets récents. */
export type RecentProject = {
	/** Chemin absolu du fichier .passage. */
	path: string;
	/** Titre lu dans le fichier .passage à la dernière ouverture. */
	title: string;
	/** Date de la dernière ouverture (ISO 8601). */
	openedAt: string;
	/** false si le fichier a été déplacé ou supprimé depuis. */
	exists: boolean;
};
