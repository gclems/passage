/** Le main renvoie un code, le renderer le traduit (clé project.versions.errors.<code>). */
export type VersionErrorCode =
	/** Le projet est dans un sous-dossier d'un dépôt plus grand. */
	| "insideRepository"
	/** Dépôt de l'auteur : fusion, rebasage ou HEAD détachée. */
	| "repositoryBusy"
	/** Un autre programme, ou un verrou oublié, retient l'historique. */
	| "locked"
	/** Forme de dépôt que Passage ne sait pas utiliser sans risque. */
	| "unsupportedRepository"
	/** books/ ou notes/ est un lien vers un autre dossier. */
	| "linkedFolder"
	/** L'historique est incomplet ou abîmé. */
	| "damaged"
	| "versionNotFound"
	/** Le tome du document n'est plus dans le projet : il ne se verrait pas. */
	| "bookMissing"
	/** La version ne contient pas de projet Passage. */
	| "notAProject"
	| "newerFormat"
	/** La version contient un chemin dangereux, ou impossible sur cet ordinateur. */
	| "unsafePath"
	/** Un fichier a changé pendant la restauration. */
	| "filesChanged"
	| "fileInUse"
	| "permissionDenied"
	| "diskFull"
	/** Le programme fourni avec Passage est absent ou bloqué. */
	| "gitUnavailable"
	| "noProject"
	| "unknown";

export type VersionError = { status: "error"; code: VersionErrorCode };

export type VersionChange = {
	kind: "document" | "structure" | "category" | "settings" | "other";
	/** Titre du document, du tome, de la catégorie… */
	title: string;
	deleted: boolean;
};

export type Version = {
	id: string;
	title: string;
	/** ISO 8601. */
	date: string;
	/** Premiers éléments touchés, documents d'abord. */
	changes: VersionChange[];
	/** Nombre d'éléments touchés. */
	total: number;
};

export type VersionPage =
	| { status: "done"; versions: Version[]; hasMore: boolean }
	| VersionError;

export type VersionDocument = {
	path: string;
	title: string;
	/** Profondeur dans la structure du tome, 0 à la racine. */
	depth: number;
};

export type VersionSection = {
	kind: "book" | "unclassified" | "trash" | "category";
	/** Titre du tome ou de la catégorie de notes. */
	title: string;
	documents: VersionDocument[];
};

export type VersionContent =
	| { status: "done"; sections: VersionSection[] }
	| VersionError;

/** content : fichier du document, null s'il n'était pas dans la version. */
export type VersionText =
	| { status: "done"; content: string | null }
	| VersionError;

/** Document du projet qu'un réglage du dossier empêche de garder. */
export type ExcludedDocument = Pick<VersionChange, "kind" | "title"> & {
	path: string;
};

/** excluded : ce que la version ne garde pas, à signaler à l'auteur. */
export type CreateVersionResult =
	| { status: "done"; excluded: ExcludedDocument[] }
	/** Rien n'a changé depuis la dernière version. */
	| { status: "unchanged"; excluded: ExcludedDocument[] }
	| VersionError;

export type RestoreVersionRequest = {
	version: string;
	/** Document à restaurer, null pour le projet entier. */
	path: string | null;
};

export type RestoreVersionResult =
	/**
	 * deleted : fichiers retirés du projet. recorded : false si l'état restauré
	 * n'a pas pu être gardé à son tour dans une version.
	 */
	| {
			status: "done";
			deleted: string[];
			recorded: boolean;
			excluded: ExcludedDocument[];
	  }
	/** Le projet est déjà dans cet état. */
	| { status: "unchanged"; excluded: ExcludedDocument[] }
	/** partial : des fichiers ont déjà été restaurés. */
	| (VersionError & { partial?: boolean; deleted?: string[] });
