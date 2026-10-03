import { ElectronAPI } from "@electron-toolkit/preload";

type Api = {
	/** Ouvre le sélecteur de dossier, renvoie null si annulé. */
	pickProject: () => Promise<string | null>;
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
