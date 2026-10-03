import { ElectronAPI } from "@electron-toolkit/preload";
import type { Locale } from "@shared/i18n";

import type {
	NewProjectCheck,
	NewProjectInput,
	NewProjectResult,
} from "./project";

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
	/** Appelé quand les paramètres sont demandés depuis le menu natif. Renvoie la fonction de désabonnement. */
	onSettingsOpen: (callback: () => void) => () => void;
	/**
	 * Signale la page courante et le projet ouvert (fichier .passage, null hors
	 * projet) au main process : état du menu, choix de la fenêtre où ouvrir un projet.
	 */
	notifyRouteChange: (pathname: string, projectPath: string | null) => void;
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
