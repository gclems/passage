import {
	appendFile,
	copyFile,
	lstat,
	mkdir,
	mkdtemp,
	open,
	readdir,
	readFile,
	realpath,
	rename,
	rm,
	stat,
	writeFile,
} from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";

import { entryType } from "../entry-type";
import { tempPath } from "../write-atomic";
import { runGit } from "./git-process";
import { VersionFailure, withRetry } from "./version-error";

// Un projet reçu de quelqu'un peut contenir un .git piégé : hooks, y compris
// dans sa configuration, filtres, fsmonitor, signature, dépôt distant… Git ne
// lit donc jamais ce .git : il travaille dans un dossier à nous, créé pour
// chaque opération, et n'emprunte au projet que son dossier d'objets. Les
// branches sont lues et écrites ici, sans Git. L'index de l'auteur ne lui est
// donné qu'en copie.

/** Dépôt d'un projet, sans avoir rien lancé. */
type Repository = {
	/** Dossier de HEAD et des opérations en cours. */
	gitDir: string;
	/** Dossier des objets et des branches, différent dans un worktree. */
	commonDir: string;
};

type Head = {
	/** Branche courante (« refs/heads/main »), null si HEAD est détachée. */
	ref: string | null;
	/** Dernière version, null s'il n'y en a aucune. */
	id: string | null;
};

/** Accès à un dépôt le temps d'une opération. */
export type GitSession = {
	head: Head;
	git: (
		args: string[],
		options?: { input?: string; workTree?: string; indexFile?: string },
	) => Promise<Buffer>;
	/**
	 * Ajoute une version à la branche courante, si elle n'a pas bougé. changes :
	 * entrées de git update-index --index-info, pour que l'index la suive.
	 */
	moveHead: (id: string, changes: string) => Promise<void>;
	/** Dossier temporaire, supprimé ensuite. */
	directory: string;
};

const OBJECT_ID = /^[0-9a-f]{40}$/;

/** Empreinte d'un dossier vide. */
const EMPTY_TREE = "4b825dc642cb6eb9a060e54bf8d69288fbee4904";

// Au-delà, un verrou est celui d'un programme arrêté en chemin.
const STALE_LOCK_MS = 10 * 60_000;

// Présents pendant une fusion, un rebasage… à finir par l'auteur.
const OPERATION_FILES = [
	"MERGE_HEAD",
	"CHERRY_PICK_HEAD",
	"REVERT_HEAD",
	"BISECT_LOG",
	"rebase-merge",
	"rebase-apply",
	"sequencer",
];

// Les seules qui ne changent pas la façon de lire objets et branches.
const KNOWN_EXTENSIONS = new Set([
	"extensions.noop",
	"extensions.noop-v1",
	"extensions.partialclone",
	"extensions.preciousobjects",
	"extensions.relativeworktrees",
	"extensions.worktreeconfig",
]);

export function isVersionId(id: unknown): id is string {
	return typeof id === "string" && OBJECT_ID.test(id);
}

async function statOrNull(path: string, follow = false) {
	try {
		return await (follow ? stat(path) : lstat(path));
	} catch (error) {
		const { code = "" } = error as NodeJS.ErrnoException;
		if (["ENOENT", "ENOTDIR"].includes(code)) return null;
		throw error;
	}
}

async function readOrNull(file: string): Promise<string | null> {
	try {
		return await withRetry(() => readFile(file, "utf8"));
	} catch (error) {
		const { code = "" } = error as NodeJS.ErrnoException;
		if (["ENOENT", "ENOTDIR", "EISDIR"].includes(code)) return null;
		throw error;
	}
}

/** Windows enverrait les identifiants de session au serveur désigné. */
function assertLocalPath(path: string): void {
	if (process.platform === "win32" && /^[\\/]{2}/.test(path)) {
		throw new VersionFailure("unsupportedRepository", path);
	}
}

/**
 * Dépôt dont la racine est celle du projet, null s'il n'y en a pas. Lève une
 * erreur si le projet est dans un dépôt plus grand.
 */
async function findRepository(root: string): Promise<Repository | null> {
	const dotGit = join(root, ".git");
	const stats = await statOrNull(dotGit);
	if (!stats) {
		await assertOutsideRepository(root);
		return null;
	}
	let repository: Repository;
	if (stats.isDirectory()) {
		repository = { gitDir: dotGit, commonDir: dotGit };
	} else if (stats.isFile()) {
		repository = await readWorktree(root, dotGit);
	} else {
		throw new VersionFailure("unsupportedRepository", "lien .git");
	}
	await assertSupported(repository.commonDir);
	return repository;
}

async function assertOutsideRepository(root: string): Promise<void> {
	let dir = await realpath(root);
	while (dir !== dirname(dir)) {
		dir = dirname(dir);
		const dotGit = join(dir, ".git");
		const stats = await statOrNull(dotGit);
		if (!stats) continue;
		if (!stats.isDirectory() || (await statOrNull(join(dotGit, "HEAD")))) {
			throw new VersionFailure("insideRepository", dir);
		}
	}
}

/**
 * Copie de travail supplémentaire (git worktree). Les deux dossiers doivent se
 * désigner l'un l'autre : sinon, un .git reçu avec le projet pourrait faire
 * écrire dans un autre dépôt de l'auteur.
 */
async function readWorktree(root: string, dotGit: string): Promise<Repository> {
	const unsupported = () =>
		new VersionFailure("unsupportedRepository", "fichier .git");
	const target = /^gitdir: (.+?)\r?\n?$/.exec(
		(await readOrNull(dotGit)) ?? "",
	)?.[1];
	if (!target) throw unsupported();
	assertLocalPath(target);
	const gitDir = resolve(root, target);
	const common = (await readOrNull(join(gitDir, "commondir")))?.trim();
	const back = (await readOrNull(join(gitDir, "gitdir")))?.trim();
	if (!common || !back) throw unsupported();
	assertLocalPath(common);
	assertLocalPath(back);
	const commonDir = resolve(gitDir, common);
	const isLinked =
		(await samePath(resolve(gitDir, back), dotGit)) &&
		(await samePath(dirname(gitDir), join(commonDir, "worktrees")));
	if (!isLinked) throw unsupported();
	return { gitDir, commonDir };
}

async function samePath(a: string, b: string): Promise<boolean> {
	try {
		return (await realpath(a)) === (await realpath(b));
	} catch {
		return false;
	}
}

/** Dossier temporaire, réservé à l'utilisateur, le temps d'une tâche. */
async function withTempDirectory<T>(
	task: (directory: string) => Promise<T>,
): Promise<T> {
	const directory = await mkdtemp(join(tmpdir(), "passage-versions-"));
	try {
		return await task(directory);
	} finally {
		await rm(directory, { recursive: true, force: true }).catch((error) =>
			console.error(error),
		);
	}
}

async function assertNoLinks(directory: string): Promise<void> {
	for (const entry of await readdir(directory, { withFileTypes: true })) {
		const path = join(directory, entry.name);
		const type = await entryType(path, entry);
		if (type.isSymbolicLink()) {
			throw new VersionFailure("unsupportedRepository", path);
		}
		if (type.isDirectory()) await assertNoLinks(path);
	}
}

/**
 * Refuse ce qui ferait lire ou écrire Git hors du dépôt : des liens, ou les
 * objets d'un autre dépôt (alternates), qui peut en désigner d'autres encore.
 */
async function assertSelfContained(commonDir: string): Promise<void> {
	for (const name of ["objects", "refs"]) {
		if (!(await statOrNull(join(commonDir, name)))?.isDirectory()) {
			throw new VersionFailure("unsupportedRepository", name);
		}
	}
	for (const name of ["info", "info/exclude", "packed-refs"]) {
		if ((await statOrNull(join(commonDir, name)))?.isSymbolicLink()) {
			throw new VersionFailure("unsupportedRepository", name);
		}
	}
	const objects = join(commonDir, "objects");
	await assertNoLinks(objects);
	const alternates = await readOrNull(join(objects, "info", "alternates"));
	if (alternates?.trim()) {
		throw new VersionFailure("unsupportedRepository", "alternates");
	}
}

async function assertSupported(commonDir: string): Promise<void> {
	await assertSelfContained(commonDir);
	const config = join(commonDir, "config");
	if (!(await statOrNull(config))?.isFile()) return;
	// Lue comme un simple fichier. GIT_DIR est un dossier vide : Git lirait sinon
	// de lui-même la configuration du projet et celles qu'elle inclut.
	const output = await withTempDirectory((directory) =>
		runGit(["config", "--file", config, "--no-includes", "--list", "-z"], {
			cwd: directory,
			env: {
				GIT_DIR: directory,
				GIT_CONFIG_GLOBAL: join(directory, "aucune"),
			},
		}),
	).catch((error) => {
		throw error instanceof VersionFailure && error.code === "gitUnavailable"
			? error
			: new VersionFailure("unsupportedRepository", "config", { cause: error });
	});
	for (const entry of output.toString("utf8").split("\0")) {
		const [name, value = ""] = entry.split("\n", 2);
		const isSupported =
			!name.startsWith("extensions.") ||
			KNOWN_EXTENSIONS.has(name) ||
			(name === "extensions.objectformat" && value === "sha1") ||
			(name === "extensions.refstorage" && value === "files");
		if (!isSupported) throw new VersionFailure("unsupportedRepository", name);
	}
}

/** Nom de branche qui reste dans refs/heads/, selon les règles de Git. */
function isBranch(ref: string): boolean {
	return (
		ref.startsWith("refs/heads/") &&
		!/[\p{Cc} ~^:?*[\\]|@\{|\.\./u.test(ref) &&
		ref
			.split("/")
			.every(
				(name) =>
					name !== "" &&
					!name.startsWith(".") &&
					!name.endsWith(".") &&
					!name.endsWith(".lock"),
			)
	);
}

async function readHead({ gitDir, commonDir }: Repository): Promise<Head> {
	const file = join(gitDir, "HEAD");
	if (!(await statOrNull(file))?.isFile()) {
		throw new VersionFailure("unsupportedRepository", "HEAD");
	}
	const content = ((await readOrNull(file)) ?? "").trim();
	if (isVersionId(content)) return { ref: null, id: content };
	const ref = /^ref:\s*(.+)$/.exec(content)?.[1];
	if (!ref || !isBranch(ref)) {
		throw new VersionFailure("unsupportedRepository", "HEAD");
	}
	return { ref, id: await readBranch(commonDir, ref) };
}

/** Version désignée par une branche, null si elle n'existe pas encore. */
async function readBranch(
	commonDir: string,
	ref: string,
): Promise<string | null> {
	// Un lien ferait lire, puis écrire, ailleurs.
	const names = ref.split("/");
	for (let depth = 1; depth <= names.length; depth++) {
		const stats = await statOrNull(join(commonDir, ...names.slice(0, depth)));
		if (stats?.isSymbolicLink()) {
			throw new VersionFailure("unsupportedRepository", ref);
		}
	}
	const loose = (await readOrNull(join(commonDir, ...names)))?.trim();
	if (loose !== undefined) {
		if (!isVersionId(loose)) throw new VersionFailure("damaged", ref);
		return loose;
	}
	const packed = (await readOrNull(join(commonDir, "packed-refs"))) ?? "";
	for (const line of packed.split(/\r?\n/)) {
		if (line.slice(41) === ref && isVersionId(line.slice(0, 40))) {
			return line.slice(0, 40);
		}
	}
	return null;
}

/** Lève une erreur si l'auteur, ou un autre programme, est au milieu d'une opération. */
async function assertWritable(
	{ gitDir }: Repository,
	head: Head,
): Promise<void> {
	for (const name of OPERATION_FILES) {
		if (await statOrNull(join(gitDir, name))) {
			throw new VersionFailure("repositoryBusy", name);
		}
	}
	if (head.ref === null) {
		throw new VersionFailure("repositoryBusy", "HEAD détachée");
	}
	// Récent, il signale un autre programme en plein travail. Oublié, il empêche
	// seulement l'index de suivre (cf. prepareIndex).
	const lock = await statOrNull(join(gitDir, "index.lock"));
	if (lock && Date.now() - lock.mtimeMs < STALE_LOCK_MS) {
		throw new VersionFailure("locked", "index.lock");
	}
}

/** Remplace la version d'une branche, sous le même verrou que Git. */
async function writeBranch(
	commonDir: string,
	ref: string,
	id: string,
	expected: string | null,
): Promise<void> {
	const file = join(commonDir, ...ref.split("/"));
	const lock = `${file}.lock`;
	await mkdir(dirname(file), { recursive: true });
	const stale = await statOrNull(lock);
	if (stale?.isFile() && Date.now() - stale.mtimeMs >= STALE_LOCK_MS) {
		await rm(lock, { force: true });
	}
	const handle = await open(lock, "wx").catch((error) => {
		throw (error as NodeJS.ErrnoException).code === "EEXIST"
			? new VersionFailure("locked", lock, { cause: error })
			: error;
	});
	try {
		try {
			if ((await readBranch(commonDir, ref)) !== expected) {
				throw new VersionFailure("locked", "la branche a bougé");
			}
			await handle.writeFile(`${id}\n`);
			await handle.sync();
		} finally {
			await handle.close();
		}
		await withRetry(() => rename(lock, file));
	} catch (error) {
		await rm(lock, { force: true }).catch((error) => console.error(error));
		throw error;
	}
}

type PreparedIndex = {
	/** Met le nouvel index en place. */
	commit: () => Promise<void>;
	/** Retire le verrou, si l'index n'a pas été mis en place. */
	release: () => Promise<void>;
};

/**
 * Prépare l'index de l'auteur pour la version à venir, sous le verrou de Git.
 * Sans cela, son prochain commit ramènerait les textes à leur ancien contenu.
 * null si l'index ne doit pas changer : des changements y sont préparés, ou il a
 * une forme qu'on ne sait pas suivre. Seul un verrou récent lève une erreur.
 */
async function prepareIndex(
	{ gitDir }: Repository,
	head: Head,
	{ git, directory }: Pick<GitSession, "git" | "directory">,
	changes: string,
): Promise<PreparedIndex | null> {
	const index = join(gitDir, "index");
	const lock = `${index}.lock`;
	let handle: Awaited<ReturnType<typeof open>>;
	try {
		handle = await open(lock, "wx");
	} catch (error) {
		const stats = await statOrNull(lock);
		if (stats && Date.now() - stats.mtimeMs < STALE_LOCK_MS) {
			throw new VersionFailure("locked", lock, { cause: error });
		}
		console.error(error);
		return null;
	}
	const release = () =>
		rm(lock, { force: true }).catch((error) => console.error(error));
	try {
		const indexFile = join(directory, "author-index");
		const stats = await statOrNull(index);
		// Sans version ni index, rien n'est préparé. Un index absent d'un dépôt qui
		// a des versions est un choix de l'auteur (git clone --no-checkout).
		const isNew = !stats && head.id === null;
		if (!isNew) {
			if (!stats?.isFile()) throw new Error("Index absent ou inattendu");
			await copyFile(index, indexFile);
			const headTree =
				head.id === null
					? EMPTY_TREE
					: (await git(["rev-parse", "--verify", `${head.id}^{tree}`]))
							.toString("utf8")
							.trim();
			const tree = await git(["write-tree"], { indexFile });
			if (tree.toString("utf8").trim() !== headTree) {
				throw new Error("Des changements sont préparés dans l'index");
			}
		}
		await git(["update-index", "-z", "--add", "--replace", "--index-info"], {
			input: changes,
			indexFile,
		});
		await handle.writeFile(await readFile(indexFile));
		await handle.sync();
		await handle.close();
	} catch (error) {
		console.warn("L'index du dépôt ne suivra pas la version :", error);
		await handle.close().catch(() => undefined);
		await release();
		return null;
	}
	return { commit: () => withRetry(() => rename(lock, index)), release };
}

async function runSession<T>(
	repository: Repository,
	head: Head,
	task: (session: GitSession) => Promise<T>,
): Promise<T> {
	const { commonDir } = repository;
	return withTempDirectory(async (directory) => {
		await mkdir(join(directory, "objects"));
		await mkdir(join(directory, "refs"));
		await writeFile(join(directory, "HEAD"), "ref: refs/heads/main\n");
		await writeFile(
			join(directory, "config"),
			[
				"[core]",
				"\trepositoryformatversion = 0",
				"\tbare = false",
				"\tlongpaths = true",
				"\tquotepath = false",
				// Écrits sur le disque avant que la branche ne les désigne.
				"\tfsync = committed",
				"\tfsmonitor = false",
				"\thooksPath = /dev/null",
				"",
			].join("\n"),
		);
		await writeFile(join(directory, "empty"), "");
		// Historique volontairement incomplet (git clone --depth).
		if ((await statOrNull(join(commonDir, "shallow")))?.isFile()) {
			await copyFile(join(commonDir, "shallow"), join(directory, "shallow"));
		}
		const git: GitSession["git"] = (
			args,
			{
				input,
				workTree = directory,
				indexFile = join(directory, "index"),
			} = {},
		) =>
			runGit(
				[
					"-c",
					`core.excludesFile=${join(commonDir, "info", "exclude")}`,
					...args,
				],
				{
					cwd: directory,
					input,
					env: {
						GIT_DIR: directory,
						GIT_WORK_TREE: workTree,
						GIT_INDEX_FILE: indexFile,
						GIT_OBJECT_DIRECTORY: join(commonDir, "objects"),
						GIT_CONFIG_GLOBAL: join(directory, "empty"),
					},
				},
			);
		const moveHead: GitSession["moveHead"] = async (id, changes) => {
			if (head.ref === null) throw new VersionFailure("repositoryBusy");
			const index = await prepareIndex(
				repository,
				head,
				{ git, directory },
				changes,
			);
			try {
				await writeBranch(commonDir, head.ref, id, head.id);
			} catch (error) {
				await index?.release();
				throw error;
			}
			// La version existe : un échec ici ne doit pas la faire croire perdue.
			await index?.commit().catch(async (error) => {
				console.error(error);
				await index.release();
			});
		};
		return task({ head, directory, git, moveHead });
	});
}

/** Ouvre le dépôt du projet en lecture. task reçoit null s'il n'y en a pas. */
export async function readRepository<T>(
	root: string,
	task: (session: GitSession | null) => Promise<T>,
): Promise<T> {
	const repository = await findRepository(root);
	if (!repository) return task(null);
	return runSession(repository, await readHead(repository), task);
}

/**
 * Ouvre le dépôt du projet pour y ajouter une version. S'il n'existe pas, il
 * n'est mis en place qu'une fois task réussie, donc avec sa première version.
 */
export async function writeRepository<T>(
	root: string,
	task: (session: GitSession) => Promise<T>,
): Promise<T> {
	const repository = await findRepository(root);
	if (repository) {
		const head = await readHead(repository);
		await assertWritable(repository, head);
		return runSession(repository, head, task);
	}

	// À côté du projet, donc sur le même disque : le renommage est immédiat.
	const staging = tempPath(root);
	const gitDir = join(staging, ".git");
	try {
		await mkdir(staging);
		await writeFile(join(staging, "empty"), "");
		await runGit(
			["init", "--quiet", "--template=", "--initial-branch=main", staging],
			{
				cwd: staging,
				env: { GIT_CONFIG_GLOBAL: join(staging, "empty") },
			},
		);
		// Si l'auteur utilise un jour Git lui-même : fichiers gardés à l'octet.
		await appendFile(
			join(gitDir, "config"),
			"[core]\n\tautocrlf = false\n\tlongpaths = true\n",
		);
		const created = { gitDir, commonDir: gitDir };
		const result = await runSession(created, await readHead(created), task);
		await withRetry(() => rename(gitDir, join(root, ".git")));
		return result;
	} finally {
		await rm(staging, { recursive: true, force: true }).catch((error) =>
			console.error(error),
		);
	}
}
