import type { UpdateNotice, UpdateProgress } from "../preload/updater";

/** Accès aux mises à jour publiées : electron-updater, ou un faux dans les tests. */
export type UpdateSource = {
	/** Version publiée plus récente que celle-ci, null si l'app est à jour. */
	check: () => Promise<string | null>;
	/** Télécharge la version trouvée par check. */
	download: () => Promise<void>;
	/** Installe la version téléchargée. Synchrone : appelé pendant la sortie de l'app. */
	install: (restart: boolean) => void;
};

export type UpdateResult =
	| { status: "upToDate" }
	| { status: "ready"; version: string }
	/** Nouvelle version que l'app ne sait pas installer elle-même. */
	| { status: "available"; version: string }
	/** finished : true une fois la version prête, false si le téléchargement échoue. */
	| { status: "downloading"; version: string; finished: Promise<boolean> }
	| { status: "failed" };

type UpdateFlowOptions = {
	source: UpdateSource;
	/** false : la nouvelle version est seulement signalée. */
	canInstall: boolean;
	/** Demande la sortie de l'app, que les fenêtres modifiées peuvent retenir. */
	quit: () => void;
	onNotice: (notice: UpdateNotice | null) => void;
	/** Étape en cours, null quand la recherche et le téléchargement sont finis. */
	onProgress: (progress: UpdateProgress | null) => void;
};

// electron-updater n'abandonne jamais une requête restée sans réponse.
export const CHECK_TIMEOUT_MS = 30_000;

function withTimeout<T>(promise: Promise<T>, ms: number): Promise<T> {
	let timer: NodeJS.Timeout;
	const timeout = new Promise<never>((_, reject) => {
		timer = setTimeout(() => reject(new Error("Délai dépassé")), ms);
	});
	return Promise.race([promise, timeout]).finally(() => clearTimeout(timer));
}

export type UpdateFlow = ReturnType<typeof createUpdateFlow>;

/** Déroulement d'une mise à jour, de la recherche à l'installation. */
export function createUpdateFlow({
	source,
	canInstall,
	quit,
	onNotice,
	onProgress,
}: UpdateFlowOptions) {
	let checking: Promise<UpdateResult> | null = null;
	let downloading: Extract<UpdateResult, { status: "downloading" }> | null =
		null;
	let readyVersion: string | null = null;
	let notice: UpdateNotice | null = null;
	let progress: UpdateProgress | null = null;
	let postponedVersion: string | null = null;
	let restarting = false;

	function announce(next: UpdateNotice): void {
		if (next.version === postponedVersion) return;
		if (next.version === notice?.version) return;
		notice = next;
		onNotice(notice);
	}

	function setProgress(next: UpdateProgress | null): void {
		progress = next;
		onProgress(progress);
	}

	async function download(version: string): Promise<boolean> {
		try {
			setProgress({ status: "downloading", version });
			await source.download();
			readyVersion = version;
			announce({ version, action: "restart" });
			return true;
		} catch (error) {
			console.error(error);
			return false;
		} finally {
			downloading = null;
			setProgress(null);
		}
	}

	async function search(): Promise<UpdateResult> {
		try {
			setProgress({ status: "checking" });
			const version = await withTimeout(source.check(), CHECK_TIMEOUT_MS);
			if (version === null) return { status: "upToDate" };
			if (!canInstall) {
				announce({ version, action: "download" });
				return { status: "available", version };
			}
			downloading = {
				status: "downloading",
				version,
				finished: download(version),
			};
			return downloading;
		} catch (error) {
			console.error(error);
			return { status: "failed" };
		} finally {
			checking = null;
			// Sinon, le téléchargement a pris le relais.
			if (!downloading) setProgress(null);
		}
	}

	return {
		getNotice: (): UpdateNotice | null => notice,
		getProgress: (): UpdateProgress | null => progress,

		/** Cherche une nouvelle version, et la télécharge si l'app sait l'installer. */
		async check(): Promise<UpdateResult> {
			// Plus de recherche une fois une version prête : en télécharger une autre
			// effacerait son fichier, alors qu'une fermeture doit pouvoir l'installer.
			if (readyVersion !== null) {
				return { status: "ready", version: readyVersion };
			}
			if (downloading) return downloading;
			checking ??= search();
			return checking;
		},

		/** « Plus tard » : l'avis de cette version ne revient pas avant le prochain lancement. */
		postpone(): void {
			if (!notice) return;
			postponedVersion = notice.version;
			notice = null;
			onNotice(null);
		},

		/** Quitte l'app pour installer la version prête, puis la relancer. */
		restart(): void {
			if (readyVersion === null) return;
			restarting = true;
			quit();
		},

		/** L'auteur a annulé la fermeture : la suivante ne relancera pas l'app. */
		quitCancelled(): void {
			restarting = false;
		},

		/** À appeler quand l'app se termine, toutes ses fenêtres étant fermées. */
		installOnQuit(): void {
			if (readyVersion === null) return;
			readyVersion = null;
			source.install(restarting);
		},
	};
}
