import { execFileSync } from "node:child_process";
import {
	existsSync,
	mkdirSync,
	mkdtempSync,
	readdirSync,
	readFileSync,
	rmSync,
	writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";

import {
	resolveEmbeddedGitDir,
	resolveGitBinary,
	resolveGitExecPath,
} from "dugite";

/** Projet de test dans un vrai dossier, au nom accentué et avec une espace. */
export function createTestProject(files: Record<string, string>) {
	const parent = mkdtempSync(join(tmpdir(), "passage-test-"));
	const root = join(parent, "Été à Paris");
	mkdirSync(root);
	const gitDir = resolveEmbeddedGitDir();
	const runGit = (args: string[], input = ""): string =>
		execFileSync(
			resolveGitBinary(gitDir),
			[
				"-c",
				"user.name=Auteur",
				"-c",
				"user.email=auteur@example.org",
				"-c",
				"core.quotepath=false",
				"-c",
				"maintenance.auto=false",
				...args,
			],
			{
				cwd: root,
				encoding: "utf8",
				input,
				stdio: "pipe",
				env: {
					...process.env,
					GIT_EXEC_PATH: resolveGitExecPath(gitDir),
					GIT_CONFIG_NOSYSTEM: "1",
					GIT_CONFIG_GLOBAL: join(parent, "aucune-configuration"),
					GIT_TEMPLATE_DIR: parent,
				},
			},
		).trim();
	const project = {
		parent,
		root,
		write(path: string, content: string | Uint8Array): void {
			const file = join(root, path);
			mkdirSync(dirname(file), { recursive: true });
			writeFileSync(file, content);
		},
		read: (path: string) => readFileSync(join(root, path), "utf8"),
		exists: (path: string) => existsSync(join(root, path)),
		remove: (path: string) =>
			rmSync(join(root, path), { recursive: true, force: true }),
		/** Tous les fichiers hors de .git, par chemin. */
		list: () =>
			readdirSync(root, { recursive: true, withFileTypes: true })
				.filter((entry) => !entry.isDirectory())
				.map((entry) =>
					join(entry.parentPath, entry.name)
						.slice(root.length + 1)
						.replaceAll("\\", "/"),
				)
				.filter((path) => !path.startsWith(".git/"))
				.sort(),
		/** Git tel que l'auteur le lancerait, pour préparer ou vérifier. */
		git: (...args: string[]) => runGit(args),
		/** Fabrique un dossier d'une version, même impossible sur le disque. */
		makeTree: (...entries: string[]) =>
			runGit(["mktree"], entries.map((entry) => `${entry}\n`).join("")),
		/** Enregistre une version écrite à la main, même invalide. */
		hashCommit: (content: string) =>
			runGit(
				["hash-object", "-t", "commit", "-w", "--stdin", "--literally"],
				content,
			),
		cleanup: () => rmSync(parent, { recursive: true, force: true }),
	};
	for (const [path, content] of Object.entries(files)) {
		project.write(path, content);
	}
	return project;
}

export type TestProject = ReturnType<typeof createTestProject>;

export const doc = (title: string, body: string) =>
	`---\ntitle: ${title}\ntype: scene\n---\n\n${body}\n`;

export const BASE_FILES = {
	"roman.passage": "format: 1\ntitle: Mon roman\nbooks:\n  - b1\n",
	"books/b1/manuscript.yaml":
		"title: Tome 1\nstory:\n  - id: aaaaaaaa\n    children:\n      - id: bbbbbbbb\ntrash: []\n",
	"books/b1/aaaaaaaa.md": doc("Le dîner", "Un."),
	"books/b1/bbbbbbbb.md": doc("La nuit", "Deux."),
	"notes/characters/config.yaml": "title: Personnages\n",
	"notes/characters/alice.md": doc("Alice", "Note."),
};
