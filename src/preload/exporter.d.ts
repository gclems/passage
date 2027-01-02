import type { PandocDocument } from "@shared/pandoc-document";

export type ExportFormat = "docx" | "epub";

/** Le main renvoie un code, le renderer le traduit (clé project.export.errors.<code>). */
export type ExportErrorCode =
	/** manuscript.yaml ou fichier .passage illisible. */
	| "invalidProject"
	/** Le tome n'a aucun document à exporter. */
	| "emptyBook"
	| "unsupportedPlatform"
	/** Hors ligne, proxy, serveur indisponible, téléchargement interrompu. */
	| "network"
	/** Le fichier téléchargé n'est pas celui attendu. */
	| "checksum"
	| "diskFull"
	| "permissionDenied"
	/** Pandoc était abîmé : supprimé, il sera téléchargé à nouveau. */
	| "pandocDamaged"
	/** Pandoc est intact, mais ne démarre pas, plante ou n'écrit rien. */
	| "pandocUnusable"
	| "conversionFailed"
	| "timeout"
	/** Le fichier à remplacer est ouvert ailleurs, ou en lecture seule. */
	| "fileInUse"
	| "unknown";

export type ExportRequest = {
	/** Nom du dossier du tome. */
	book: string;
	format: ExportFormat;
	/** Identifiants des documents sans fichier dont l'auteur accepte l'absence. */
	acceptedMissing: string[];
	/** true si l'auteur accepte de télécharger Pandoc. */
	allowDownload: boolean;
};

export type MissingDocument = { id: string; title: string };

export type ExportResult =
	/** name : nom du fichier écrit. */
	| { status: "done"; name: string }
	| { status: "cancelled" }
	/** Rien n'est exporté tant que ces absences ne sont pas acceptées. */
	| { status: "missingDocuments"; documents: MissingDocument[] }
	/** size : taille du téléchargement, en octets. */
	| { status: "pandocRequired"; version: string; size: number }
	| { status: "error"; code: ExportErrorCode };

export type PreviewRequest = Pick<ExportRequest, "book" | "format">;

export type PreviewResult =
	/** missing : documents sans fichier, donc hors de l'aperçu. */
	| { status: "done"; document: PandocDocument; missing: MissingDocument[] }
	| { status: "error"; code: ExportErrorCode };

export type ExportProgress =
	/** Octets reçus et attendus. */
	| { step: "download"; received: number; total: number }
	| { step: "install" }
	| { step: "convert" };
