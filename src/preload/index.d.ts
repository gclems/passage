import { ElectronAPI } from "@electron-toolkit/preload";

import type {
	NewProjectCheck,
	NewProjectInput,
	NewProjectResult,
} from "./project";

type Api = {
	/** Ouvre le sélecteur de dossier, renvoie null si annulé. */
	pickProject: () => Promise<string | null>;
	/** Vérifie l'emplacement et le titre d'un nouveau projet, renvoie le chemin final prévu. */
	checkNewProject: (input: NewProjectInput) => Promise<NewProjectCheck>;
	/** Crée le dossier du projet et sa structure de base. */
	createProject: (input: NewProjectInput) => Promise<NewProjectResult>;
	/** Appelé quand un projet est ouvert depuis le menu natif. Renvoie la fonction de désabonnement. */
	onProjectOpen: (callback: (path: string) => void) => () => void;
	/** Appelé quand le projet est fermé depuis le menu natif. Renvoie la fonction de désabonnement. */
	onProjectClose: (callback: () => void) => () => void;
	/** Signale la page courante au main process (état des entrées du menu). */
	notifyRouteChange: (pathname: string) => void;
};

declare global {
	interface Window {
		electron: ElectronAPI;
		api: Api;
	}
}
