import { ElectronAPI } from "@electron-toolkit/preload";
import type { BookTarget } from "@shared/books";
import type { Locale } from "@shared/i18n";

import type {
	ExportProgress,
	ExportRequest,
	ExportResult,
	PreviewRequest,
	PreviewResult,
} from "./exporter";
import type {
	NewProjectCheck,
	NewProjectInput,
	NewProjectResult,
} from "./project";
import type { DirectoryEntry, DraftFile, FsRoot } from "./project-fs";
import type { RecentProject } from "./recent-projects";
import type { UnsavedChoice } from "./unsaved-changes";
import type { UpdateNotice, UpdateProgress } from "./updater";
import type {
	CreateVersionResult,
	RestoreVersionRequest,
	RestoreVersionResult,
	VersionContent,
	VersionPage,
	VersionText,
} from "./versions";

type Api = {
	/** Ouvre le sélecteur de dossier, renvoie null si annulé. */
	pickDirectory: () => Promise<string | null>;
	/** Ouvre le sélecteur de fichier de projet (.passage), renvoie null si annulé. */
	pickProject: () => Promise<string | null>;
	/**
	 * Fichier de projet transmis par l'OS au lancement (double-clic), ou null.
	 * À appeler une fois onProjectOpen abonné : les ouvertures suivantes passent par lui.
	 */
	takePendingProject: () => Promise<string | null>;
	/** Vérifie l'emplacement et le titre d'un nouveau projet, renvoie le chemin final prévu. */
	checkNewProject: (input: NewProjectInput) => Promise<NewProjectCheck>;
	/** Crée le dossier du projet et sa structure de base. */
	createProject: (input: NewProjectInput) => Promise<NewProjectResult>;
	/** Appelé avec le fichier d'entrée d'un projet ouvert depuis le menu natif ou l'OS. Renvoie la fonction de désabonnement. */
	onProjectOpen: (callback: (path: string) => void) => () => void;
	/** Appelé quand le projet est fermé depuis le menu natif. Renvoie la fonction de désabonnement. */
	onProjectClose: (callback: () => void) => () => void;
	/**
	 * Fichiers du projet ouvert dans la fenêtre. Les chemins sont relatifs au
	 * dossier du fichier .passage (séparateur « / ») ; le main refuse tout
	 * chemin qui en sort. Les erreurs rejettent la promesse ;
	 * projectFsErrorCode (@shared/project-fs-error) en donne le code à traduire.
	 */
	projectFs: {
		/** Ouvre le projet (fichier .passage) pour cette fenêtre, surveille son dossier et renvoie l'arborescence. */
		open: (projectFile: string) => Promise<FsRoot>;
		/** Arrête la surveillance du projet ouvert. */
		close: () => Promise<void>;
		/** Relit l'arborescence complète. */
		readTree: () => Promise<FsRoot>;
		/** Contenu d'un fichier texte (UTF-8). */
		readFile: (path: string) => Promise<string>;
		/** Remplace le contenu d'un fichier (écriture atomique), le crée avec ses dossiers parents au besoin. */
		writeFile: (path: string, content: string) => Promise<void>;
		/** Crée un fichier, échoue s'il existe déjà. */
		createFile: (path: string, content?: string) => Promise<void>;
		/** Crée un dossier (et ses parents), échoue s'il existe déjà. */
		createDirectory: (path: string) => Promise<void>;
		/** Tout ce que contient un dossier, y compris ce que readTree ne montre pas. */
		listDirectory: (path: string) => Promise<DirectoryEntry[]>;
		/** Renomme ou déplace un fichier ou dossier, échoue si la cible existe. */
		rename: (from: string, to: string) => Promise<void>;
		/** Envoie un fichier ou dossier à la corbeille de l'OS. */
		delete: (path: string) => Promise<void>;
		/** Crée un tome vide, listé en dernier, et renvoie le nom de son dossier. */
		createBook: (title: string) => Promise<string>;
		/** Change la place d'un tome (nom de son dossier) dans le projet. */
		moveBook: (name: string, target: BookTarget) => Promise<void>;
		/**
		 * Envoie le dossier d'un tome à la corbeille de l'OS, puis le retire de la
		 * liste. Échoue sans rien supprimer s'il ne contient pas exactement
		 * expected, renvoyé par listDirectory.
		 */
		deleteBook: (name: string, expected: DirectoryEntry[]) => Promise<void>;
		/** Retire de la liste un tome dont le dossier n'existe pas. */
		unlistBook: (name: string) => Promise<void>;
		/** Brouillons de reprise laissés dans le projet, contenu à valider. */
		listDrafts: () => Promise<DraftFile[]>;
		/** Crée ou remplace un brouillon de reprise. */
		writeDraft: (id: string, content: string) => Promise<void>;
		/** Supprime définitivement un brouillon de reprise. */
		removeDraft: (id: string) => Promise<void>;
		/** Appelé avec l'arborescence à chaque changement sur le disque (Passage ou externe). Renvoie la fonction de désabonnement. */
		onChange: (callback: (tree: FsRoot) => void) => () => void;
	};
	/** Historique des projets ouverts, alimenté par le main à chaque ouverture. */
	recentProjects: {
		/** Du plus récent au plus ancien. */
		list: () => Promise<RecentProject[]>;
		/** Retire un projet (chemin de son fichier .passage) de l'historique. */
		remove: (path: string) => Promise<void>;
	};
	/** Export d'un tome. Le main choisit le programme, ses arguments et la destination. */
	exporter: {
		/**
		 * Exporte le tome tel qu'il est sur le disque, après avoir demandé où
		 * l'enregistrer. Ne rejette pas : un échec est un résultat. Un seul export à
		 * la fois par fenêtre.
		 */
		export: (request: ExportRequest) => Promise<ExportResult>;
		/**
		 * Le tome tel qu'il est sur le disque, comme l'export le donnerait à Pandoc.
		 * N'écrit et ne télécharge rien. Ne rejette pas : un échec est un résultat.
		 */
		preview: (request: PreviewRequest) => Promise<PreviewResult>;
		/** Arrête l'export ou le téléchargement en cours. */
		cancel: () => void;
		/** Montre le dernier fichier exporté dans le gestionnaire de fichiers. */
		showInFolder: () => void;
		/** Appelé au fil de l'export. Renvoie la fonction de désabonnement. */
		onProgress: (callback: (progress: ExportProgress) => void) => () => void;
	};
	/**
	 * Versions du projet ouvert dans la fenêtre, telles que le disque les garde.
	 * Aucune ne rejette : un échec est un résultat.
	 */
	versions: {
		/** Versions de la plus récente à la plus ancienne. after : dernière version déjà reçue. */
		list: (after: string | null) => Promise<VersionPage>;
		/** Garde l'état des fichiers dans une nouvelle version. */
		create: (title: string) => Promise<CreateVersionResult>;
		/** Documents d'une version, rangés comme ils l'étaient. */
		read: (version: string) => Promise<VersionContent>;
		/** Fichier d'un document dans une version, en-tête compris. */
		readText: (version: string, path: string) => Promise<VersionText>;
		/** Garde l'état actuel dans une version, puis remet celui demandé. */
		restore: (request: RestoreVersionRequest) => Promise<RestoreVersionResult>;
		/** Appelé quand les versions sont demandées depuis le menu natif. Renvoie la fonction de désabonnement. */
		onOpen: (callback: (view: "create" | "history") => void) => () => void;
	};
	/** Mise à jour de l'application, cherchée et téléchargée par le main. */
	updater: {
		/** Nouvelle version à signaler, pour une fenêtre ouverte après son annonce. */
		getNotice: () => Promise<UpdateNotice | null>;
		/** Quitte Passage pour installer la version prête, puis le relance. Les fenêtres modifiées peuvent l'annuler. */
		restart: () => void;
		/** Retire l'avis de toutes les fenêtres. */
		postpone: () => void;
		/** Ouvre la page de la dernière version dans le navigateur. */
		openReleasePage: () => void;
		/** Appelé quand l'avis change, null s'il n'y a plus rien à signaler. Renvoie la fonction de désabonnement. */
		onNotice: (callback: (notice: UpdateNotice | null) => void) => () => void;
		/** Recherche ou téléchargement en cours, pour une fenêtre ouverte entre-temps. */
		getProgress: () => Promise<UpdateProgress | null>;
		/** Appelé à chaque étape, null quand plus rien n'est en cours. Renvoie la fonction de désabonnement. */
		onProgress: (
			callback: (progress: UpdateProgress | null) => void,
		) => () => void;
	};
	/** Appelé quand l'export est demandé depuis le menu natif. Renvoie la fonction de désabonnement. */
	onExportOpen: (callback: () => void) => () => void;
	/** Appelé quand l'aperçu est demandé depuis le menu natif. Renvoie la fonction de désabonnement. */
	onPreviewOpen: (callback: () => void) => () => void;
	/** Signale au main si la fenêtre a des modifications non enregistrées : il retient alors sa fermeture. */
	notifyUnsaved: (hasUnsaved: boolean) => void;
	/** Demande quoi faire des modifications non enregistrées. */
	askUnsaved: () => Promise<UnsavedChoice>;
	/**
	 * Appelé quand la fermeture de la fenêtre est retenue. Le callback renvoie
	 * true pour la laisser se fermer. Renvoie la fonction de désabonnement.
	 */
	onWindowCloseRequested: (callback: () => Promise<boolean>) => () => void;
	/** Appelé quand les paramètres sont demandés depuis le menu natif. Renvoie la fonction de désabonnement. */
	onSettingsOpen: (callback: () => void) => () => void;
	/**
	 * Signale la page courante et le projet ouvert (fichier .passage, null hors
	 * projet) au main process : état du menu, choix de la fenêtre où ouvrir un projet.
	 */
	notifyRouteChange: (pathname: string, projectPath: string | null) => void;
	/** Signale au main la langue du texte du projet ouvert, null hors projet : menu, correcteur. */
	notifyTextLanguage: (language: string | null) => void;
	/** true si la typographie française est appliquée à la saisie. */
	getTypography: () => Promise<boolean>;
	/** Appelé quand ce réglage change. Renvoie la fonction de désabonnement. */
	onTypographyChange: (callback: (enabled: boolean) => void) => () => void;
	/** true si la ligne du curseur reste au centre pendant la frappe. */
	getTypewriter: () => Promise<boolean>;
	/** Change ce réglage dans toutes les fenêtres et l'enregistre. */
	setTypewriter: (enabled: boolean) => void;
	/** Appelé quand ce réglage change. Renvoie la fonction de désabonnement. */
	onTypewriterChange: (callback: (enabled: boolean) => void) => () => void;
	/** Signale le mode concentration au main : plein écran de la fenêtre, état du menu. */
	notifyFocusMode: (enabled: boolean) => void;
	/** Appelé quand le mode concentration est demandé ou quitté depuis le menu natif. Renvoie la fonction de désabonnement. */
	onFocusModeToggle: (callback: () => void) => () => void;
	/** Langue courante de l'application. */
	getLocale: () => Promise<Locale>;
	/** Change la langue de toute l'application (menu natif compris) et l'enregistre. */
	setLocale: (locale: Locale) => Promise<void>;
	/** Appelé quand la langue change. Renvoie la fonction de désabonnement. */
	onLocaleChange: (callback: (locale: Locale) => void) => () => void;
};

declare global {
	interface Window {
		electron: ElectronAPI;
		api: Api;
	}
}
