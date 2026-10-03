/** Valeurs du formulaire de création de projet. */
export type NewProjectInput = {
	title: string;
	path: string;
};

/** Le main renvoie un code, le renderer le traduit (clé newProject.errors.<code>). */
export type NewProjectError = {
	field: keyof NewProjectInput;
	code:
		| "pathNotFound"
		| "pathUnreadable"
		| "invalidTitle"
		| "fileExists"
		| "folderNotEmpty"
		| "createFailed";
	/** Valeurs à interpoler dans le message. */
	params?: Record<string, string>;
};

export type NewProjectCheck = {
	/** Chemin du dossier qui sera créé, null s'il ne peut pas être déterminé. */
	targetPath: string | null;
	errors: NewProjectError[];
};

export type NewProjectResult =
	/** projectPath : chemin du fichier d'entrée (.passage) du projet créé. */
	{ ok: true; projectPath: string } | { ok: false; errors: NewProjectError[] };
