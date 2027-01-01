import { GitExitError } from "./git-process";
import {
	type GitSession,
	isVersionId,
	readRepository,
	writeRepository,
} from "./git-repository";
import {
	isProjectPath,
	listProjectFiles,
	PROJECT_PATHSPEC,
} from "./project-files";
import { VersionFailure } from "./version-error";

/** Fichier gardé dans une version. blob : empreinte de son contenu. */
export type StoredFile = { path: string; blob: string; size: number };

export type FileChange = {
	path: string;
	/** Contenu après le changement, ou juste avant une suppression. */
	blob: string;
	deleted: boolean;
};

export type StoredVersion = {
	id: string;
	title: string;
	/** ISO 8601. */
	date: string;
	changes: FileChange[];
};

export type SnapshotOptions = {
	title: string;
	/** Auteur à inscrire, null pour un nom neutre. */
	author: string | null;
	/** Chemins à garder même si .gitignore les exclut. */
	include?: string[];
	/** false : rien n'est créé. files : contenu actuel du projet, par chemin. */
	shouldCreate?: (files: ReadonlyMap<string, string>) => boolean;
};

export type Snapshot = {
	/** Nouvelle version, null si rien n'a changé depuis la dernière. */
	id: string | null;
	files: ReadonlyMap<string, string>;
	/** Fichiers du projet qu'un .gitignore exclut, et qui ne sont donc pas gardés. */
	excluded: string[];
};

/**
 * Historique d'un projet, par le dossier de celui-ci. Aucune lecture n'écrit
 * dans le projet, et aucune version n'est jamais retirée.
 */
export interface GitService {
	/** Versions de la plus récente à la plus ancienne, après celle donnée. */
	listVersions(
		root: string,
		after: string | null,
		limit: number,
	): Promise<{ versions: StoredVersion[]; hasMore: boolean }>;
	/** Titre et date d'une version. */
	readVersion(
		root: string,
		version: string,
	): Promise<Pick<StoredVersion, "title" | "date">>;
	/** Garde l'état du disque dans une nouvelle version. */
	createSnapshot(root: string, options: SnapshotOptions): Promise<Snapshot>;
	/** Fichiers du projet dans une version. */
	listFiles(root: string, version: string): Promise<StoredFile[]>;
	/**
	 * Contenus, par empreinte. maxSize : les plus gros sont omis. Un contenu
	 * absent est une erreur.
	 */
	readBlobs(
		root: string,
		blobs: string[],
		maxSize?: number,
	): Promise<Map<string, Buffer>>;
}

const NEUTRAL_AUTHOR = "Passage";
const AUTHOR_EMAIL = "passage@localhost";
const MAX_TITLE_LENGTH = 200;

const REGULAR_MODES = ["100644", "100755"];

/** Chemin lu dans une version. Un nom qui n'est pas en UTF-8 est refusé plus loin. */
type TreeEntry = StoredFile & { mode: string };

async function readTree(git: GitSession["git"], id: string) {
	const output = await git(["ls-tree", "-r", "-z", "-l", "--full-tree", id]);
	return output
		.toString("utf8")
		.split("\0")
		.filter(Boolean)
		.map((line): TreeEntry => {
			const tab = line.indexOf("\t");
			const [mode, , blob, size] = line.slice(0, tab).split(/ +/);
			return { path: line.slice(tab + 1), mode, blob, size: Number(size) || 0 };
		});
}

/** Fichiers que .gitignore exclut. */
async function readIgnored(
	git: GitSession["git"],
	root: string,
	paths: string[],
): Promise<Set<string>> {
	if (paths.length === 0) return new Set();
	try {
		const output = await git(["check-ignore", "-z", "--stdin", "--no-index"], {
			input: paths.map((path) => `${path}\0`).join(""),
			workTree: root,
		});
		return new Set(output.toString("utf8").split("\0").filter(Boolean));
	} catch (error) {
		// 1 : aucun fichier exclu.
		if (error instanceof GitExitError && error.exitCode === 1) return new Set();
		throw error;
	}
}

/** Une ligne par chemin, entre guillemets si son nom le demande. */
function quotePath(path: string): string {
	return /["\n\r]/.test(path)
		? `"${path
				.replace(/["\\]/g, "\\$&")
				.replaceAll("\n", "\\n")
				.replaceAll("\r", "\\r")}"`
		: path;
}

/** Enregistre les contenus tels quels : ni filtre, ni conversion de fin de ligne. */
async function storeFiles(
	git: GitSession["git"],
	root: string,
	paths: string[],
): Promise<Map<string, string>> {
	if (paths.length === 0) return new Map();
	const output = await git(
		["hash-object", "-w", "--no-filters", "--stdin-paths"],
		{
			input: paths.map((path) => `${quotePath(`${root}/${path}`)}\n`).join(""),
		},
	);
	const blobs = output.toString("utf8").trim().split("\n");
	if (blobs.length !== paths.length || !blobs.every(isVersionId)) {
		throw new VersionFailure("unknown", "hash-object");
	}
	return new Map(paths.map((path, index) => [path, blobs[index]]));
}

/** Titre sur une ligne. */
function cleanTitle(title: string): string {
	return title
		.replace(/[\p{Cc}\u2028\u2029]+/gu, " ")
		.trim()
		.slice(0, MAX_TITLE_LENGTH);
}

/** Git refuse un nom sans lettre, et certains signes. */
function cleanAuthor(author: string | null): string {
	const name = cleanTitle(author ?? "").replace(/[<>]/g, "");
	return /[\p{L}\p{N}]/u.test(name) ? name : NEUTRAL_AUTHOR;
}

async function createSnapshot(
	root: string,
	{ title, author, include = [], shouldCreate }: SnapshotOptions,
): Promise<Snapshot> {
	// Avant d'ouvrir le dépôt : rien n'est créé si un fichier est illisible.
	const disk = await listProjectFiles(root);
	return writeRepository(root, async ({ git, head, moveHead }) => {
		const parent = head.id === null ? [] : await readTree(git, head.id);
		const tracked = new Map(
			parent
				.filter(({ mode }) => REGULAR_MODES.includes(mode))
				.map((entry) => [entry.path, entry]),
		);

		// Un fichier déjà suivi le reste, comme dans Git.
		const candidates = disk.filter(
			(path) => !tracked.has(path) && !include.includes(path),
		);
		const ignored = await readIgnored(git, root, candidates);
		const files = await storeFiles(
			git,
			root,
			disk.filter((path) => !ignored.has(path)),
		);
		const excluded = [...ignored];
		if (shouldCreate && !shouldCreate(files)) {
			return { id: null, files, excluded };
		}

		const changes = [
			...[...tracked.keys()]
				.filter((path) => isProjectPath(path) && !files.has(path))
				.map((path) => `0 ${"0".repeat(40)}\t${path}\0`),
			...[...files]
				.filter(([path, blob]) => tracked.get(path)?.blob !== blob)
				.map(
					([path, blob]) =>
						`${tracked.get(path)?.mode ?? "100644"} ${blob}\t${path}\0`,
				),
		].join("");
		if (changes === "" && head.id !== null) {
			return { id: null, files, excluded };
		}

		// Index temporaire, à partir de la dernière version. Ce qui n'est pas au
		// projet (README, liens…) y reste tel quel.
		if (head.id !== null) await git(["read-tree", head.id]);
		await git(["update-index", "-z", "--add", "--replace", "--index-info"], {
			input: changes,
		});
		const tree = (await git(["write-tree"])).toString("utf8").trim();
		const name = cleanAuthor(author);
		const commit = await git(
			[
				"-c",
				`user.name=${name}`,
				"-c",
				`user.email=${AUTHOR_EMAIL}`,
				"commit-tree",
				"--no-gpg-sign",
				...(head.id === null ? [] : ["-p", head.id]),
				"-F",
				"-",
				tree,
			],
			{ input: `${cleanTitle(title) || NEUTRAL_AUTHOR}\n` },
		);
		const id = commit.toString("utf8").trim();
		await moveHead(id, changes);
		return { id, files, excluded };
	});
}

/** Date ISO. Une date impossible, dans un dépôt reçu, ne cache pas les autres. */
function toIsoDate(seconds: string): string {
	const milliseconds = Number(seconds) * 1000;
	const limit = Date.UTC(9999, 11, 31);
	return new Date(
		Math.max(0, Math.min(milliseconds || 0, limit)),
	).toISOString();
}

// Marque le début d'une version, qu'aucun chemin ne peut porter à cette place.
const VERSION_MARK = "\x01";

/** Sortie de git log --raw -z : champs et chemins séparés par des NUL. */
function parseLog(output: string): StoredVersion[] {
	const versions: StoredVersion[] = [];
	const tokens = output.split("\0");
	for (let index = 0; index < tokens.length; index++) {
		const token = tokens[index].replace(/^\n/, "");
		if (token.startsWith(VERSION_MARK)) {
			versions.push({
				id: token.slice(1),
				date: toIsoDate(tokens[++index]),
				title: tokens[++index],
				changes: [],
			});
		} else if (token.startsWith(":")) {
			const [, mode, before, after, status] = token.split(" ");
			const path = tokens[++index];
			const deleted = status === "D";
			const isRegular = REGULAR_MODES.includes(
				deleted ? token.slice(1, 7) : mode,
			);
			if (isRegular && isProjectPath(path)) {
				versions
					.at(-1)
					?.changes.push({ path, blob: deleted ? before : after, deleted });
			}
		}
	}
	return versions;
}

async function listVersions(
	root: string,
	after: string | null,
	limit: number,
): Promise<{ versions: StoredVersion[]; hasMore: boolean }> {
	return readRepository(root, async (session) => {
		const start = after ?? session?.head.id ?? null;
		if (!session || start === null) return { versions: [], hasMore: false };
		const output = await session.git([
			"log",
			"-z",
			"--first-parent",
			"--diff-merges=first-parent",
			"--root",
			"--raw",
			"--no-renames",
			"--no-abbrev",
			"--no-show-signature",
			`--format=${VERSION_MARK}%H%x00%ct%x00%s`,
			`--max-count=${limit + 1}`,
			...(after === null ? [] : ["--skip=1"]),
			start,
			"--",
			...PROJECT_PATHSPEC,
		]);
		const versions = parseLog(output.toString("utf8"));
		return {
			versions: versions.slice(0, limit),
			hasMore: versions.length > limit,
		};
	});
}

async function readVersion(root: string, version: string) {
	return readRepository(root, async (session) => {
		if (!session || !isVersionId(version)) {
			throw new VersionFailure("versionNotFound", String(version));
		}
		const output = await session.git([
			"log",
			"--max-count=1",
			"--no-show-signature",
			"--format=%ct%x00%s",
			version,
			"--",
		]);
		const [seconds, title] = output.toString("utf8").trimEnd().split("\0");
		return { title, date: toIsoDate(seconds) };
	});
}

async function listFiles(root: string, version: string): Promise<StoredFile[]> {
	return readRepository(root, async (session) => {
		if (!session || !isVersionId(version)) {
			throw new VersionFailure("versionNotFound", String(version));
		}
		const entries = await readTree(session.git, version);
		return entries
			.filter(
				({ path, mode }) => REGULAR_MODES.includes(mode) && isProjectPath(path),
			)
			.map(({ path, blob, size }) => ({ path, blob, size }));
	});
}

async function readBlobs(
	root: string,
	blobs: string[],
	maxSize = Number.POSITIVE_INFINITY,
): Promise<Map<string, Buffer>> {
	const contents = new Map<string, Buffer>();
	let wanted = [...new Set(blobs)];
	if (wanted.length === 0) return contents;
	return readRepository(root, async (session) => {
		if (!session) throw new VersionFailure("versionNotFound");
		if (Number.isFinite(maxSize)) {
			const sizes = await session.git(["cat-file", "--batch-check"], {
				input: wanted.map((blob) => `${blob}\n`).join(""),
			});
			const lines = sizes.toString("utf8").split("\n");
			wanted = wanted.filter(
				(_, index) => !(Number(lines[index]?.split(" ")[2]) > maxSize),
			);
		}
		const output = await session.git(["cat-file", "--batch"], {
			input: wanted.map((blob) => `${blob}\n`).join(""),
		});
		// « <empreinte> blob <taille> », le contenu, puis une fin de ligne.
		let offset = 0;
		for (const blob of wanted) {
			const end = output.indexOf("\n", offset);
			const [id, type, size] = output.toString("utf8", offset, end).split(" ");
			if (id !== blob || type !== "blob") {
				throw new VersionFailure("damaged", blob);
			}
			const start = end + 1;
			offset = start + Number(size) + 1;
			contents.set(blob, output.subarray(start, offset - 1));
		}
		return contents;
	});
}

/** Historique dans un dépôt Git à la racine du projet, avec le Git de dugite. */
export const gitService: GitService = {
	listVersions,
	readVersion,
	createSnapshot,
	listFiles,
	readBlobs,
};
