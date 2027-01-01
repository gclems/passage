/**
 * Entrée de l'arborescence d'un projet. path : chemin relatif à la racine du
 * projet (dossier du fichier .passage), séparateur « / », "" pour la racine.
 */
export type FsNode =
	| { kind: "file"; name: string; path: string }
	| { kind: "directory"; name: string; path: string; children: FsNode[] };

/** Brouillon de reprise (.passage/recovery/<id>.json), contenu non vérifié. */
export type DraftFile = { id: string; content: string };

/** Dossier racine du projet. */
export type FsRoot = Extract<FsNode, { kind: "directory" }>;
