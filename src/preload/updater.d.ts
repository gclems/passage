/** Nouvelle version à signaler à l'auteur. */
export type UpdateNotice = {
	version: string;
	/** restart : téléchargée, à installer. download : à aller chercher sur sa page. */
	action: "restart" | "download";
};

/** Étape en cours d'une mise à jour, à montrer discrètement. */
export type UpdateProgress =
	| { status: "checking" }
	| { status: "downloading"; version: string };
