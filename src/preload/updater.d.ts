/** Nouvelle version à signaler à l'auteur. */
export type UpdateNotice = {
	version: string;
	/** restart : téléchargée, à installer. download : à aller chercher sur sa page. */
	action: "restart" | "download";
};
