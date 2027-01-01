import { createHash } from "node:crypto";
import {
	access,
	mkdir,
	open,
	readdir,
	readFile,
	rename,
	rm,
	stat,
	writeFile,
} from "node:fs/promises";
import { basename, join } from "node:path";
import { setTimeout as delay } from "node:timers/promises";

import { tempPath } from "../write-atomic";
import { extractFile } from "./archive";
import { ExportError } from "./export-error";
import type { PandocRelease } from "./pandoc-release";

// Sans rien recevoir pendant ce temps, le téléchargement est abandonné.
const STALL_MS = 30_000;

// Sous Windows, un antivirus retient un moment un exécutable tout juste écrit.
const RENAME_DELAYS_MS = [100, 300, 1000, 2000];
const RETRIED = new Set(["EPERM", "EACCES", "EBUSY"]);

/** Taille et empreinte de l'exécutable, relevées à l'installation. */
const FINGERPRINT_FILE = "fingerprint.json";

/** Comme fetch. Dans l'application : net.fetch, qui suit le proxy du système. */
export type Download = (
	url: string,
	options: { signal: AbortSignal },
) => Promise<Response>;

export type InstallOptions = {
	release: PandocRelease;
	/** Dossier de cette version, créé d'un coup une fois complet. */
	directory: string;
	download: Download;
	signal: AbortSignal;
	/** Octets reçus. */
	onDownload: (received: number) => void;
	/** Le téléchargement est vérifié, l'extraction commence. */
	onInstall: () => void;
	stallMs?: number;
};

export function pandocExecutable(
	directory: string,
	release: PandocRelease,
): string {
	return join(directory, basename(release.executable));
}

// Installations en cours, dans une autre fenêtre : à ne pas nettoyer.
const active = new Set<string>();

/**
 * Télécharge, vérifie et installe Pandoc dans directory. Rien n'y apparaît
 * avant la fin : un échec ou une annulation ne laisse pas d'installation
 * partielle.
 */
export async function installPandoc(options: InstallOptions): Promise<void> {
	const { release, directory, signal, onInstall } = options;
	const root = join(directory, "..");
	await mkdir(root, { recursive: true });
	const staging = tempPath(root);
	const content = join(staging, basename(directory));
	active.add(staging);
	try {
		await mkdir(content, { recursive: true });
		const archive = join(staging, "archive");
		await downloadArchive(archive, options);

		signal.throwIfAborted();
		onInstall();
		await extractFile(
			archive,
			release.archive,
			release.executable,
			pandocExecutable(content, release),
			0o755,
		);
		for (const license of release.licenses) {
			await extractFile(
				archive,
				release.archive,
				license,
				join(content, basename(license)),
			);
		}
		await writeFile(
			join(content, FINGERPRINT_FILE),
			await readFingerprint(pandocExecutable(content, release)),
		);
		signal.throwIfAborted();
		await moveInstallation(content, pandocExecutable(directory, release));
	} finally {
		// Un nettoyage raté ne doit pas masquer l'erreur d'origine.
		await rm(staging, { recursive: true, force: true }).catch((error) =>
			console.error(error),
		);
		active.delete(staging);
	}
	await removeOthers(root, basename(directory));
}

async function downloadArchive(
	target: string,
	{ release, download, signal, onDownload, stallMs = STALL_MS }: InstallOptions,
): Promise<void> {
	const stall = new AbortController();
	const aborted = AbortSignal.any([signal, stall.signal]);
	const timer = setTimeout(() => stall.abort(), stallMs);
	// L'annulation doit aboutir même si la lecture en cours ne s'arrête pas.
	const interruption = new Promise<never>((_, reject) => {
		aborted.addEventListener("abort", () => reject(aborted.reason), {
			once: true,
		});
	});
	interruption.catch(() => undefined);
	const network = <T>(task: Promise<T>): Promise<T> =>
		Promise.race([task, interruption]).catch((error) => {
			signal.throwIfAborted();
			throw new ExportError("network", String(error), { cause: error });
		});

	const file = await open(target, "wx");
	let reader: ReadableStreamDefaultReader<Uint8Array> | undefined;
	try {
		signal.throwIfAborted();
		const response = await network(download(release.url, { signal: aborted }));
		if (!response.ok || !response.body) {
			throw new ExportError("network", `HTTP ${response.status}`);
		}
		reader = response.body.getReader();
		const hash = createHash("sha256");
		let received = 0;
		for (;;) {
			const { done, value } = await network(reader.read());
			if (done) break;
			timer.refresh();
			received += value.length;
			if (received > release.size) {
				throw new ExportError("checksum", "fichier trop long");
			}
			hash.update(value);
			await file.writeFile(value);
			onDownload(received);
		}
		if (received < release.size) {
			throw new ExportError("network", `${received} octets reçus`);
		}
		const digest = hash.digest("hex");
		if (digest !== release.sha256) throw new ExportError("checksum", digest);
	} finally {
		clearTimeout(timer);
		reader?.cancel().catch(() => undefined);
		await file.close();
	}
}

async function exists(path: string): Promise<boolean> {
	return access(path).then(
		() => true,
		() => false,
	);
}

/** Met en place le dossier complet. Une autre fenêtre a pu le faire avant. */
async function moveInstallation(
	source: string,
	executable: string,
): Promise<void> {
	const directory = join(executable, "..");
	if (await exists(executable)) return;
	// Reste d'une installation sans exécutable (antivirus…).
	await rm(directory, { recursive: true, force: true });
	for (const wait of [...RENAME_DELAYS_MS, null]) {
		try {
			await rename(source, directory);
			return;
		} catch (error) {
			if (await exists(executable)) return;
			const { code = "" } = error as NodeJS.ErrnoException;
			if (wait === null || !RETRIED.has(code)) throw error;
			await delay(wait);
		}
	}
}

/** Supprime les autres versions, et ce qu'un arrêt brutal a pu laisser. */
async function removeOthers(root: string, current: string): Promise<void> {
	try {
		for (const name of await readdir(root)) {
			const path = join(root, name);
			if (name === current || active.has(path)) continue;
			await rm(path, { recursive: true, force: true });
		}
	} catch (error) {
		console.error(error);
	}
}

export async function isPandocInstalled(
	directory: string,
	release: PandocRelease,
): Promise<boolean> {
	try {
		return (await stat(pandocExecutable(directory, release))).isFile();
	} catch {
		return false;
	}
}

/** Contenu de FINGERPRINT_FILE pour cet exécutable. */
async function readFingerprint(executable: string): Promise<string> {
	const file = await open(executable);
	try {
		const { size } = await file.stat();
		const hash = createHash("sha256");
		for await (const chunk of file.createReadStream({ autoClose: false })) {
			hash.update(chunk);
		}
		return JSON.stringify({ size, sha256: hash.digest("hex") });
	} finally {
		await file.close();
	}
}

/**
 * true si l'exécutable a disparu, ou n'est plus celui qui a été installé. Une
 * lecture refusée (antivirus…) ne prouve rien : false.
 */
export async function isPandocDamaged(
	directory: string,
	release: PandocRelease,
): Promise<boolean> {
	try {
		const installed = await readFile(join(directory, FINGERPRINT_FILE), "utf8");
		const current = await readFingerprint(pandocExecutable(directory, release));
		return current !== installed;
	} catch (error) {
		console.error(error);
		return (error as NodeJS.ErrnoException).code === "ENOENT";
	}
}
