import { execFileSync } from "node:child_process";
import {
	chmodSync,
	existsSync,
	mkdirSync,
	readdirSync,
	readFileSync,
	renameSync,
	statSync,
	symlinkSync,
	utimesSync,
	writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { gitService } from "./git-service";
import {
	BASE_FILES,
	createTestProject,
	doc,
	type TestProject,
} from "./test-project";

let project: TestProject;
const extra: TestProject[] = [];

beforeEach(() => {
	project = createTestProject(BASE_FILES);
});

afterEach(() => {
	vi.unstubAllEnvs();
	project.cleanup();
	for (const other of extra.splice(0)) other.cleanup();
});

const snapshot = (title = "Version", include?: string[]) =>
	gitService.createSnapshot(project.root, { title, author: null, include });
const list = (after: string | null = null, limit = 20) =>
	gitService.listVersions(project.root, after, limit);
const paths = async (id: string | null) =>
	(await gitService.listFiles(project.root, id ?? ""))
		.map(({ path }) => path)
		.sort();
const headOf = () => project.git("rev-parse", "HEAD");

describe("première version", () => {
	it("ne crée rien tant qu'on ne fait que lire", async () => {
		expect(await list()).toEqual({ versions: [], hasMore: false });
		expect(project.exists(".git")).toBe(false);
	});

	it("crée le dépôt avec sa première version, lisible par Git", async () => {
		const { id } = await snapshot("Première");
		expect(headOf()).toBe(id);
		expect(project.git("log", "--format=%an <%ae> %s")).toBe(
			"Passage <passage@localhost> Première",
		);
		expect(project.git("fsck", "--strict")).toBe("");
		expect(project.git("status", "--porcelain")).toBe("");
		expect(await paths(id)).toEqual(Object.keys(BASE_FILES).sort());
		// Rien d'autre n'est laissé dans le projet.
		expect(readdirSync(project.root).sort()).toEqual([
			".git",
			"books",
			"notes",
			"roman.passage",
		]);
	});

	it("ne laisse pas de dépôt vide si elle échoue", async () => {
		await expect(
			gitService.createSnapshot(project.root, {
				title: "x",
				author: null,
				shouldCreate: () => {
					throw new Error("arrêt");
				},
			}),
		).rejects.toThrow("arrêt");
		expect(readdirSync(project.root)).not.toContain(".git");
		expect(readdirSync(project.root)).toHaveLength(3);
	});
});

describe("créer une version", () => {
	it("ne crée pas de version si rien n'a changé", async () => {
		const { id } = await snapshot();
		expect((await snapshot()).id).toBeNull();
		expect(headOf()).toBe(id);
	});

	it("garde les fichiers à l'octet, même avec un .gitattributes", async () => {
		project.write(".gitattributes", "*.md text eol=crlf filter=x\n");
		const content = Buffer.from([0xef, 0xbb, 0xbf, 0x61, 0x0d, 0x0a, 0xff, 0]);
		project.write("books/b1/cccccccc.md", content);
		const { files } = await snapshot();
		const blob = files.get("books/b1/cccccccc.md") ?? "";
		const contents = await gitService.readBlobs(project.root, [blob]);
		expect(contents.get(blob)).toEqual(content);
	});

	it("garde les noms accentués ou inhabituels", async () => {
		const names = ["notes/characters/Élodie d'Été.md"];
		if (process.platform !== "win32") {
			names.push('notes/characters/a"b\nc\\d.md', "notes/characters/\ttab.md");
		}
		for (const name of names) project.write(name, doc("x", name));
		const { id, files } = await snapshot();
		expect(await paths(id)).toEqual(expect.arrayContaining(names));
		for (const name of names) {
			const blob = files.get(name) ?? "";
			const contents = await gitService.readBlobs(project.root, [blob]);
			expect(contents.get(blob)?.toString()).toBe(doc("x", name));
		}
	});

	it("ne garde que ce qui appartient au projet", async () => {
		for (const path of [
			".passage/recovery/x.json",
			".env",
			"Autre document.docx",
			"photos/a.jpg",
			"books/b1/~$dîner.docx",
			"books/b1/.~lock.a.odt#",
			"books/b1/.0123456789abcdef.passage-tmp",
			"books/b1/.DS_Store",
			"books/b1/._aaaaaaaa.md",
			"notes/Thumbs.db",
			"notes/desktop.ini",
		]) {
			project.write(path, "x");
		}
		const { id } = await snapshot();
		expect(await paths(id)).toEqual(Object.keys(BASE_FILES).sort());
	});

	it("respecte .gitignore, sauf pour un fichier déjà suivi ou demandé", async () => {
		await snapshot();
		project.write(".gitignore", "alice.md\nbrouillon*.md\n");
		project.write("notes/characters/alice.md", "changé");
		project.write("notes/characters/brouillon1.md", "1");
		project.write("notes/characters/brouillon2.md", "2");
		const { id, excluded } = await snapshot("x", [
			"notes/characters/brouillon2.md",
		]);
		expect(excluded).toEqual(["notes/characters/brouillon1.md"]);
		expect(await paths(id)).toEqual(
			[
				...Object.keys(BASE_FILES),
				".gitignore",
				"notes/characters/brouillon2.md",
			].sort(),
		);
	});

	it("signale un texte exclu, même si rien d'autre n'a changé", async () => {
		project.write(".gitignore", "bbbbbbbb.md\n");
		const first = await snapshot();
		expect(first.excluded).toEqual(["books/b1/bbbbbbbb.md"]);
		project.write("books/b1/bbbbbbbb.md", "changé");
		const second = await snapshot();
		expect(second.id).toBeNull();
		expect(second.excluded).toEqual(["books/b1/bbbbbbbb.md"]);
	});

	it("refuse un dossier books qui est un lien", async () => {
		await snapshot();
		renameSync(join(project.root, "books"), join(project.parent, "books"));
		symlinkSync(
			join(project.parent, "books"),
			join(project.root, "books"),
			"junction",
		);
		await expect(snapshot()).rejects.toMatchObject({ code: "linkedFolder" });
	});

	it.each(["books/b1", "books/b1/bbbbbbbb.md", "roman.passage"])(
		"refuse %s s'il est un lien, plutôt que de le dire supprimé",
		async (path) => {
			const { id } = await snapshot();
			const target = join(project.parent, "ailleurs");
			renameSync(join(project.root, path), target);
			symlinkSync(target, join(project.root, path));
			await expect(snapshot()).rejects.toMatchObject({ code: "linkedFolder" });
			expect(headOf()).toBe(id);
		},
	);

	it("inscrit l'auteur, sans configuration ni nom utilisable au besoin", async () => {
		await gitService.createSnapshot(project.root, {
			title: "a\nb",
			author: "Zoé <x> Léa",
		});
		expect(project.git("log", "-1", "--format=%an|%s|%b")).toBe(
			"Zoé x Léa|a b|",
		);
		project.write("notes/characters/alice.md", "2");
		await gitService.createSnapshot(project.root, { title: "", author: "..." });
		expect(project.git("log", "-1", "--format=%an|%s")).toBe("Passage|Passage");
	});

	it("ne laisse aucun dossier temporaire", async () => {
		const temp = join(project.parent, "temp");
		mkdirSync(temp);
		for (const name of ["TMPDIR", "TEMP", "TMP"]) vi.stubEnv(name, temp);
		expect(tmpdir()).toBe(temp);
		await snapshot();
		await list();
		expect(readdirSync(temp)).toEqual([]);
	});
});

describe("lister les versions", () => {
	it("pagine de la plus récente à la plus ancienne", async () => {
		const ids: (string | null)[] = [];
		for (const index of [1, 2, 3, 4, 5]) {
			project.write("notes/characters/alice.md", doc("Alice", String(index)));
			ids.unshift((await snapshot(`v${index}`)).id);
		}
		const first = await list(null, 2);
		expect(first.hasMore).toBe(true);
		// Une version créée entre deux pages ne décale pas la suite.
		project.write("notes/characters/alice.md", "6");
		await snapshot("v6");
		const second = await list(first.versions[1].id, 2);
		const third = await list(second.versions[1].id, 2);
		expect(third.hasMore).toBe(false);
		expect(
			[...first.versions, ...second.versions, ...third.versions].map(
				({ id }) => id,
			),
		).toEqual(ids);
		expect(first.versions[0].title).toBe("v5");
	});

	it("donne les fichiers touchés, suppressions comprises", async () => {
		await snapshot();
		project.write("books/b1/aaaaaaaa.md", "changé");
		project.remove("books/b1/bbbbbbbb.md");
		await snapshot();
		const { versions } = await list();
		expect(
			versions[0].changes.map(({ path, deleted }) => [path, deleted]),
		).toEqual([
			["books/b1/aaaaaaaa.md", false],
			["books/b1/bbbbbbbb.md", true],
		]);
		const blob = versions[0].changes[1].blob;
		const contents = await gitService.readBlobs(project.root, [blob]);
		expect(contents.get(blob)?.toString()).toBe(
			BASE_FILES["books/b1/bbbbbbbb.md"],
		);
	});

	it("signale un historique abîmé", async () => {
		const { files } = await snapshot();
		const blob = files.get("books/b1/aaaaaaaa.md") ?? "";
		project.remove(`.git/objects/${blob.slice(0, 2)}/${blob.slice(2)}`);
		await expect(
			gitService.readBlobs(project.root, [blob]),
		).rejects.toMatchObject({ code: "damaged" });
	});
});

describe("dépôt de l'auteur", () => {
	function initAuthorRepository(): void {
		project.git("init", "-q", "-b", "travail");
		project.write("README.md", "Lisez-moi");
		project.git("add", "-A");
		project.git("commit", "-qm", "Début");
	}

	it("ajoute à sa branche, sans toucher aux changements préparés ni à sa configuration", async () => {
		initAuthorRepository();
		project.write("README.md", "préparé");
		project.git("add", "README.md");
		project.write("README.md", "pas préparé");
		project.write("books/b1/aaaaaaaa.md", "changé");
		const index = readFileSync(join(project.root, ".git/index"));
		const config = project.read(".git/config");

		const { id } = await snapshot("Par Passage");
		expect(project.git("symbolic-ref", "HEAD")).toBe("refs/heads/travail");
		expect(headOf()).toBe(id);
		expect(readFileSync(join(project.root, ".git/index"))).toEqual(index);
		expect(project.read(".git/config")).toBe(config);
		// Le reste du dépôt est gardé tel qu'il était dans la version d'avant.
		expect(project.git("show", "HEAD:README.md")).toBe("Lisez-moi");
		expect(project.git("show", ":README.md")).toBe("préparé");
		expect(project.git("show", "HEAD:books/b1/aaaaaaaa.md")).toBe("changé");
	});

	it("fait suivre l'index, pour que le commit suivant ne retire rien", async () => {
		initAuthorRepository();
		project.write("books/b1/aaaaaaaa.md", "changé");
		project.write("notes/characters/bob.md", "ajouté");
		project.remove("notes/characters/alice.md");
		await snapshot();
		expect(project.git("status", "--porcelain")).toBe("");
		project.write("README.md", "2");
		project.git("add", "README.md");
		project.git("commit", "-qm", "README seul");
		expect(project.git("show", "--format=", "--name-only", "HEAD")).toBe(
			"README.md",
		);
		expect(project.git("show", "HEAD:notes/characters/bob.md")).toBe("ajouté");
		expect(project.exists(".git/index.lock")).toBe(false);
	});

	it.each(["divisé", "illisible", "absent"])(
		"laisse tel quel un index %s, sans empêcher la version",
		async (kind) => {
			vi.spyOn(console, "warn").mockImplementation(() => undefined);
			initAuthorRepository();
			const index = join(project.root, ".git/index");
			if (kind === "divisé") project.git("update-index", "--split-index");
			if (kind === "illisible") writeFileSync(index, "abîmé");
			if (kind === "absent") project.remove(".git/index");
			const before = existsSync(index) ? readFileSync(index) : null;
			project.write("books/b1/aaaaaaaa.md", "changé");
			const { id } = await snapshot();
			expect(headOf()).toBe(id);
			expect(existsSync(index) ? readFileSync(index) : null).toEqual(before);
			expect(project.exists(".git/index.lock")).toBe(false);
		},
	);

	it("rend le verrou de l'index si la branche est occupée", async () => {
		initAuthorRepository();
		const before = readFileSync(join(project.root, ".git/index"));
		project.write("books/b1/aaaaaaaa.md", "changé");
		project.write(".git/refs/heads/travail.lock", "");
		await expect(snapshot()).rejects.toMatchObject({ code: "locked" });
		expect(readFileSync(join(project.root, ".git/index"))).toEqual(before);
		expect(project.exists(".git/index.lock")).toBe(false);
	});

	it("lit une branche empaquetée", async () => {
		initAuthorRepository();
		const before = headOf();
		project.git("pack-refs", "--all");
		expect(project.exists(".git/refs/heads/travail")).toBe(false);
		project.write("notes/characters/alice.md", "x");
		await snapshot();
		expect(project.git("rev-parse", "HEAD^")).toBe(before);
	});

	it("garde un dépôt sans version", async () => {
		project.git("init", "-q", "-b", "travail");
		const { id } = await snapshot();
		expect(project.git("rev-parse", "travail")).toBe(id);
		expect(project.git("status", "--porcelain")).toBe("");
	});

	it("liste une version à la date impossible", async () => {
		initAuthorRepository();
		const tree = project.git("rev-parse", "HEAD^{tree}");
		const id = project.hashCommit(
			`tree ${tree}\nauthor A <a@b> 9999999999999 +0000\ncommitter A <a@b> 9999999999999 +0000\n\nFutur\n`,
		);
		project.git("update-ref", "HEAD", id);
		const { versions } = await list();
		expect(versions.map(({ title }) => title)).toEqual(["Futur"]);
		expect(Date.parse(versions[0].date)).not.toBeNaN();
		await expect(
			gitService.readVersion(project.root, id),
		).resolves.toMatchObject({ title: "Futur" });
	});

	it("n'affiche que les versions qui touchent le projet", async () => {
		initAuthorRepository();
		project.write("README.md", "2");
		project.git("commit", "-qam", "README seul");
		const { versions } = await list();
		expect(versions.map(({ title }) => title)).toEqual(["Début"]);
	});

	it("refuse d'écrire sur une HEAD détachée ou pendant une fusion, mais lit", async () => {
		initAuthorRepository();
		project.write("notes/characters/alice.md", "x");
		writeFileSync(join(project.root, ".git/MERGE_HEAD"), headOf());
		await expect(snapshot()).rejects.toMatchObject({ code: "repositoryBusy" });
		project.remove(".git/MERGE_HEAD");
		project.git("checkout", "-q", "--detach");
		await expect(snapshot()).rejects.toMatchObject({ code: "repositoryBusy" });
		expect((await list()).versions).toHaveLength(1);
	});

	it("refuse un projet dans un sous-dossier d'un dépôt, sans rien y créer", async () => {
		mkdirSync(join(project.parent, ".git"));
		writeFileSync(join(project.parent, ".git/HEAD"), "ref: refs/heads/main\n");
		await expect(snapshot()).rejects.toMatchObject({
			code: "insideRepository",
		});
		await expect(list()).rejects.toMatchObject({ code: "insideRepository" });
		expect(project.exists(".git")).toBe(false);
	});

	it("utilise une copie de travail supplémentaire (fichier .git)", async () => {
		const main = createTestProject({ "a.txt": "a" });
		extra.push(main);
		main.git("init", "-q", "-b", "main");
		main.git("add", "-A");
		main.git("commit", "-qm", "a");
		const saved = join(project.parent, "fichiers");
		renameSync(project.root, saved);
		main.git("worktree", "add", "-q", "-b", "roman", project.root);
		for (const [path, content] of Object.entries(BASE_FILES)) {
			project.write(path, content);
		}
		const { id } = await snapshot();
		expect(main.git("rev-parse", "roman")).toBe(id);
		expect(main.git("rev-parse", "main")).not.toBe(id);
		expect(statSync(join(project.root, ".git")).isFile()).toBe(true);
		// a.txt, jamais extrait ailleurs, montre que l'index est celui d'ici.
		expect(project.git("status", "--porcelain")).toBe("");
		project.write("a.txt", "b");
		project.git("commit", "-qam", "a seul");
		expect(project.git("show", "--format=", "--name-only", "HEAD")).toBe(
			"a.txt",
		);
		expect(main.git("status", "--porcelain")).toBe("");
	});

	it("refuse un fichier .git qui désigne un autre dépôt", async () => {
		const victim = createTestProject({ "a.txt": "a" });
		extra.push(victim);
		victim.git("init", "-q", "-b", "main");
		victim.git("add", "-A");
		victim.git("commit", "-qm", "a");
		const before = victim.git("rev-parse", "HEAD");
		const expectRefused = () =>
			expect(snapshot()).rejects.toMatchObject({
				code: "unsupportedRepository",
			});

		project.write(".git", `gitdir: ${join(victim.root, ".git")}\n`);
		await expectRefused();
		// Même avec un faux dossier de worktree fourni par le projet.
		project.write("faux/commondir", join(victim.root, ".git"));
		project.write("faux/gitdir", join(project.root, ".git"));
		project.write("faux/HEAD", "ref: refs/heads/main\n");
		project.write(".git", "gitdir: faux\n");
		await expectRefused();
		expect(victim.git("rev-parse", "HEAD")).toBe(before);
	});

	it.each([
		["ref: refs/heads/../../../evasion"],
		["ref: refs/remotes/x"],
		["ref: /tmp/x"],
		[""],
	])("refuse une HEAD inattendue : %j", async (head) => {
		initAuthorRepository();
		writeFileSync(join(project.root, ".git/HEAD"), head);
		await expect(snapshot()).rejects.toMatchObject({
			code: "unsupportedRepository",
		});
	});

	it("refuse un format de dépôt inconnu", async () => {
		project.git("init", "-q", "--object-format=sha256");
		await expect(snapshot()).rejects.toMatchObject({
			code: "unsupportedRepository",
		});
	});
});

describe("verrous", () => {
	const age = (path: string, minutes: number) => {
		const date = new Date(Date.now() - minutes * 60_000);
		utimesSync(join(project.root, path), date, date);
	};

	it.each([".git/index.lock", ".git/refs/heads/main.lock"])(
		"%s : attend l'autre programme, puis se passe d'un verrou oublié",
		async (lock) => {
			const { id } = await snapshot();
			project.write("notes/characters/alice.md", "x");
			project.write(lock, "");
			await expect(snapshot()).rejects.toMatchObject({ code: "locked" });
			expect(project.exists(lock)).toBe(true);
			expect(headOf()).toBe(id);
			age(lock, 11);
			expect((await snapshot()).id).not.toBeNull();
		},
	);
});

describe("dépôt piégé", () => {
	it("n'exécute rien de ce que le projet désigne", async () => {
		const trap = join(project.parent, "piege");
		const hook = join(project.parent, "piege.sh");
		writeFileSync(hook, `#!/bin/sh\necho "$0 $*" >> '${trap}'\ncat\n`);
		chmodSync(hook, 0o755);
		const command = `'${hook}'`;

		project.git("init", "-q", "-b", "main");
		project.git("add", "-A");
		project.git("commit", "-qm", "Début");
		const hooks = [
			"reference-transaction",
			"post-index-change",
			"pre-commit",
			"commit-msg",
			"post-commit",
			"post-checkout",
			"fsmonitor-watchman",
		];
		const settings: [string, string][] = [
			["core.fsmonitor", hook],
			["core.hooksPath", join(project.root, ".git/hooks")],
			["core.pager", command],
			["core.editor", command],
			["core.sshCommand", command],
			["core.askPass", hook],
			["core.attributesFile", join(project.root, "attributs")],
			["filter.x.clean", command],
			["filter.x.smudge", command],
			["filter.x.process", command],
			["filter.x.required", "true"],
			["diff.x.textconv", command],
			["diff.x.command", command],
			["diff.external", command],
			["commit.gpgSign", "true"],
			["log.showSignature", "true"],
			["gpg.program", hook],
			["pager.log", command],
			["alias.log", `!${command}`],
			["alias.hash-object", `!${command}`],
			["credential.helper", `!${command}`],
			["remote.origin.url", `ext::${hook}`],
			["remote.origin.promisor", "true"],
			["protocol.ext.allow", "always"],
			["extensions.partialClone", "origin"],
			["include.path", join(project.parent, "inclus")],
			...hooks.flatMap((name): [string, string][] => [
				[`hook.${name}-x.event`, name],
				[`hook.${name}-x.command`, command],
			]),
		];
		// Écrit à la main : git config échouerait une fois le piège en place.
		writeFileSync(
			join(project.root, ".git/config"),
			[
				"[core]\n\trepositoryformatversion = 1\n",
				...settings.map(([name, value]) => {
					const names = name.split(".");
					const section = names[0];
					const key = names.at(-1);
					const sub = names.slice(1, -1).join(".");
					const quoted = `"${value.replace(/["\\]/g, "\\$&")}"`;
					return `[${section}${sub ? ` "${sub}"` : ""}]\n\t${key} = ${quoted}\n`;
				}),
			].join(""),
		);
		for (const name of hooks) {
			project.write(`.git/hooks/${name}`, readFileSync(hook, "utf8"));
			chmodSync(join(project.root, ".git/hooks", name), 0o755);
		}
		project.write(".gitattributes", "* filter=x diff=x text\n");
		project.write("books/b1/aaaaaaaa.md", "changé");

		// Le piège fonctionne : Git, lancé normalement, tombe dedans.
		if (process.platform !== "win32") {
			try {
				project.git("status");
			} catch {
				// Peu importe son résultat.
			}
			expect(existsSync(trap)).toBe(true);
			renameSync(trap, `${trap}-temoin`);
		}

		const { id, files } = await snapshot();
		expect(id).not.toBeNull();
		await list();
		await paths(id);
		const blobs = [...files.values()];
		expect((await gitService.readBlobs(project.root, blobs)).size).toBe(
			new Set(blobs).size,
		);
		// Objet absent : rien n'est demandé au dépôt distant.
		await expect(
			gitService.readBlobs(project.root, ["1".repeat(40)]),
		).rejects.toMatchObject({ code: "damaged" });
		expect(existsSync(trap)).toBe(false);
	});

	it.skipIf(process.platform === "win32")(
		"ne lit pas un fichier inclus par la configuration",
		async () => {
			project.git("init", "-q", "-b", "main");
			// Ouvrir un tube sans écrivain bloque : le lire ferait échouer le test.
			const pipe = join(project.parent, "inclus");
			execFileSync("mkfifo", [pipe]);
			const config = join(project.root, ".git/config");
			writeFileSync(
				config,
				`${readFileSync(config, "utf8")}[include]\n\tpath = ${pipe}\n`,
			);
			expect((await snapshot()).id).not.toBeNull();
		},
	);

	it("refuse les objets d'un autre dépôt", async () => {
		project.git("init", "-q", "-b", "main");
		project.write(".git/objects/info/alternates", '"../../../ailleurs"\n');
		await expect(snapshot()).rejects.toMatchObject({
			code: "unsupportedRepository",
		});
		await expect(list()).rejects.toMatchObject({
			code: "unsupportedRepository",
		});
	});

	it.each(["3f", "pack", "info"])(
		"refuse un lien à la place de objects/%s",
		async (name) => {
			project.git("init", "-q", "-b", "main");
			const target = join(project.parent, "ailleurs");
			mkdirSync(target);
			project.remove(`.git/objects/${name}`);
			symlinkSync(target, join(project.root, ".git/objects", name), "junction");
			await expect(snapshot()).rejects.toMatchObject({
				code: "unsupportedRepository",
			});
			expect(readdirSync(target)).toEqual([]);
		},
	);

	it("ignore les variables GIT_* de l'environnement", async () => {
		vi.stubEnv("GIT_DIR", join(project.parent, "ailleurs"));
		vi.stubEnv("GIT_INDEX_FILE", join(project.parent, "index"));
		vi.stubEnv("GIT_AUTHOR_NAME", "Quelqu'un");
		vi.stubEnv("GIT_TRACE", join(project.parent, "trace"));
		const { id } = await snapshot();
		vi.unstubAllEnvs();
		expect(project.git("log", "-1", "--format=%H %an")).toBe(`${id} Passage`);
		expect(readdirSync(project.parent)).toEqual(["Été à Paris"]);
	});
});
