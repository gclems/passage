/** Valeurs du formulaire de création de projet. */
export type NewProjectInput = {
	title: string;
	path: string;
};

export type NewProjectError = {
	field: keyof NewProjectInput;
	message: string;
};

export type NewProjectCheck = {
	/** Chemin du dossier qui sera créé, null s'il ne peut pas être déterminé. */
	targetPath: string | null;
	errors: NewProjectError[];
};

export type NewProjectResult =
	| { ok: true; projectPath: string }
	| { ok: false; errors: NewProjectError[] };
