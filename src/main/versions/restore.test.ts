import {
	existsSync,
	mkdirSync,
	readdirSync,
	renameSync,
	symlinkSync,
	writeFileSync,
} from "node:fs";
import { join } from "node:path";

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { type GitService, gitService } from "./git-service";
import { assertSafePath, isProjectPath } from "./project-files";
import { restoreVersion } from "./restore";
import {
	BASE_FILES,
	createTestProject,
	doc,
	type TestProject,
} from "./test-project";
import {
	describeVersions,
	readVersionSections,
	readVersionText,
} from "./version-content";
import { withRetry } from "./version-error";

const DINNER = "books/b1/aaaaaaaa.md";
const NIGHT = "books/b1/bbbbbbbb.md";

let project: TestProject;
let first: string;

const create = async (title: string): Promise<string> =>
	(await gitService.createSnapshot(project.root, { title, author: null })).id ??
	"";
const restore = (
	path: string | null,
	version = first,
	service: GitService = gitService,
) =>
	restoreVersion(service, {
		root: project.root,
		projectFile: "roman.passage",
		version,
		path,
		author: null,
		titles: { backup: "Sauvegarde", restored: "Restauration" },
	});
const titles = async () =>
	(await gitService.listVersions(project.root, null, 50)).versions.map(
		({ title }) => title,
	);
const show = (revision: string, path: string) =>
	project.git("show", `${revision}:${path}`);

beforeEach(async () => {
	vi.spyOn(console, "error").mockImplementation(() => undefined);
	project = createTestProject(BASE_FILES);
	first = await create("Première");
});

afterEach(() => {
	vi.restoreAllMocks();
	project.cleanup();
});

describe("restaurer un document", () => {
	it("garde d'abord l'état actuel, et ajoute une version", async () => {
		project.write(DINNER, doc("Le dîner", "Réécrit."));
		project.write(NIGHT, doc("La nuit", "Gardé."));
		expect(await restore(DINNER)).toEqual({
			status: "done",
			deleted: [],
			recorded: true,
			excluded: [],
		});
		expect(project.read(DINNER)).toBe(BASE_FILES[DINNER]);
		expect(project.read(NIGHT)).toBe(doc("La nuit", "Gardé."));
		expect(await titles()).toEqual(["Restauration", "Sauvegarde", "Première"]);
		expect(show("HEAD^", DINNER)).toContain("Réécrit.");
	});

	it("recrée un document et sa catégorie disparus", async () => {
		project.remove("notes/characters");
		await restore("notes/characters/alice.md");
		expect(project.read("notes/characters/alice.md")).toBe(
			BASE_FILES["notes/characters/alice.md"],
		);
	});

	it("ne crée pas de version s'il est déjà dans cet état", async () => {
		project.write(NIGHT, "autre changement");
		expect(await restore(DINNER)).toEqual({
			status: "unchanged",
			excluded: [],
		});
		expect(await titles()).toEqual(["Première"]);
	});

	it("garde un fichier exclu par .gitignore avant de le remplacer", async () => {
		project.remove(NIGHT);
		await create("Sans la nuit");
		project.write(".gitignore", "bbbbbbbb.md\n");
		project.write(NIGHT, "texte ignoré");
		await restore(NIGHT);
		expect(show("HEAD^", NIGHT)).toBe("texte ignoré");
		expect(project.read(NIGHT)).toBe(BASE_FILES[NIGHT]);
	});

	it("nomme ce qui est exclu, et garde ce qui vient d'être restauré", async () => {
		project.git("rm", "-rq", "--cached", "books");
		project.write(".gitignore", "books/\n");
		project.git("add", ".gitignore");
		project.git("commit", "-qm", "Sans les tomes");
		const result = await restore(DINNER);
		expect(result).toMatchObject({ status: "unchanged" });

		project.write(DINNER, doc("Le dîner", "Réécrit."));
		expect(await restore(DINNER)).toEqual({
			status: "done",
			deleted: [],
			recorded: true,
			excluded: [
				{ path: NIGHT, kind: "document", title: "La nuit" },
				{
					path: "books/b1/manuscript.yaml",
					kind: "structure",
					title: "Tome 1",
				},
			],
		});
		expect(show("HEAD^", DINNER)).toContain("Réécrit.");
		expect(`${show("HEAD", DINNER)}\n`).toBe(BASE_FILES[DINNER]);
	});

	it("refuse un document dont le tome n'est plus dans le projet", async () => {
		project.write("roman.passage", "format: 1\ntitle: x\n");
		project.remove("books/b1");
		expect(await restore(DINNER)).toMatchObject({ code: "bookMissing" });
		expect(project.exists("books/b1")).toBe(false);
	});

	it("accepte un tome absent de l'ordre, qui est affiché", async () => {
		project.write("roman.passage", "format: 1\ntitle: x\nbooks: []\n");
		project.write(DINNER, "changé");
		expect(await restore(DINNER)).toMatchObject({ status: "done" });
		expect(project.read(DINNER)).toBe(BASE_FILES[DINNER]);

		// Affiché aussi sans manuscript.yaml, avec ses seuls textes.
		project.remove("books/b1/manuscript.yaml");
		project.write(DINNER, "changé");
		expect(await restore(DINNER)).toMatchObject({ status: "done" });
	});
});

describe("restaurer le projet", () => {
	it("remet tout en place, et retrouve ensuite ce qui a été retiré", async () => {
		const added = "books/b1/cccccccc.md";
		project.write(DINNER, "changé");
		project.remove(NIGHT);
		project.write(added, doc("Ajout", "Trois."));
		project.write("notes/lieux/config.yaml", "title: Lieux\n");
		project.write("notes/lieux/paris.md", doc("Paris", "Ville."));
		project.write("roman.passage", "format: 1\ntitle: Nouveau titre\n");
		project.write("Hors du projet.txt", "à moi");
		const before = project.list();

		const result = await restore(null);
		expect(result).toMatchObject({ status: "done", recorded: true });
		expect(result).toHaveProperty(
			"deleted",
			expect.arrayContaining([added, "notes/lieux/paris.md"]),
		);
		expect(project.list()).toEqual(
			[...Object.keys(BASE_FILES), "Hors du projet.txt"].sort(),
		);
		for (const [path, content] of Object.entries(BASE_FILES)) {
			expect(project.read(path)).toBe(content);
		}
		expect(project.exists("notes/lieux")).toBe(false);

		// La sauvegarde rend exactement l'état d'avant.
		await restore(null, project.git("rev-parse", "HEAD^"));
		expect(project.list()).toEqual(before);
		expect(project.read(added)).toBe(doc("Ajout", "Trois."));
		expect(await titles()).toHaveLength(4);
	});

	it("remet les tomes et leur ordre, puis l'état d'avant", async () => {
		const config = (...books: string[]) =>
			`format: 1\ntitle: T\nbooks:\n${books.map((name) => `  - ${name}\n`).join("")}`;
		project.write("books/b2/manuscript.yaml", "title: Tome 2\n");
		project.write("books/b2/aaaaaaaa.md", doc("Ailleurs", "Trois."));
		project.write("roman.passage", config("b2", "b1"));
		const both = await create("Deux tomes");
		const before = project.list();

		// Supprimé, ajouté et réordonné depuis.
		project.remove("books/b2");
		project.write("books/b3/manuscript.yaml", "title: Tome 3\n");
		project.write("roman.passage", config("b1", "b3"));
		await restore(null, both);
		expect(project.list()).toEqual(before);
		expect(project.exists("books/b3")).toBe(false);
		expect(project.read("roman.passage")).toBe(config("b2", "b1"));

		await restore(null, project.git("rev-parse", "HEAD^"));
		expect(project.exists("books/b2")).toBe(false);
		expect(project.read("books/b3/manuscript.yaml")).toBe("title: Tome 3\n");
		expect(project.read("roman.passage")).toBe(config("b1", "b3"));
	});

	it("garde le nom du fichier d'entrée ouvert", async () => {
		renameSync(
			join(project.root, "roman.passage"),
			join(project.root, "renommé.passage"),
		);
		const result = await restoreVersion(gitService, {
			root: project.root,
			projectFile: "renommé.passage",
			version: first,
			path: null,
			author: null,
			titles: { backup: "Sauvegarde", restored: "Restauration" },
		});
		expect(result).toEqual({
			status: "unchanged",
			excluded: [],
		});
		expect(project.exists("renommé.passage")).toBe(true);
		expect(project.exists("roman.passage")).toBe(false);
	});

	it("gère un nom qui ne diffère que par la casse", async () => {
		renameSync(join(project.root, DINNER), join(project.root, "tmp"));
		renameSync(
			join(project.root, "tmp"),
			join(project.root, "books/b1/AAAAAAAA.md"),
		);
		project.write("books/b1/AAAAAAAA.md", "majuscules");
		expect(await restore(null)).toMatchObject({ status: "done" });
		expect(project.read(DINNER)).toBe(BASE_FILES[DINNER]);
		expect(project.list()).toEqual(Object.keys(BASE_FILES).sort());
	});

	it("refuse une version sans projet, ou d'un format plus récent", async () => {
		project.write("roman.passage", "format: 99\ntitle: x\n");
		const newer = await create("Plus récente");
		project.remove("roman.passage");
		const none = await create("Sans projet");
		project.write("roman.passage", BASE_FILES["roman.passage"]);
		expect(await restore(null, newer)).toMatchObject({ code: "newerFormat" });
		expect(await restore(null, none)).toMatchObject({ code: "notAProject" });
		expect(project.read("roman.passage")).toBe(BASE_FILES["roman.passage"]);
	});
});

describe("interruption", () => {
	/** Service dont la sauvegarde est suivie d'un changement sur le disque. */
	const changedDuring = (change: () => void): GitService => ({
		...gitService,
		createSnapshot: async (root, options) => {
			const snapshot = await gitService.createSnapshot(root, options);
			if (options.title === "Sauvegarde") change();
			return snapshot;
		},
	});

	it("ne remplace ni ne supprime un fichier changé depuis la sauvegarde", async () => {
		project.write(DINNER, "deux");
		const result = await restore(
			DINNER,
			first,
			changedDuring(() => project.write(DINNER, "trois")),
		);
		expect(result).toMatchObject({ code: "filesChanged", partial: false });
		expect(project.read(DINNER)).toBe("trois");

		const added = "notes/characters/bob.md";
		project.write(added, "Bob");
		const second = await restore(
			null,
			first,
			changedDuring(() => project.write(added, "Bob, suite")),
		);
		expect(second).toMatchObject({ code: "filesChanged", partial: true });
		expect(project.read(added)).toBe("Bob, suite");
	});

	it("arrêtée au milieu, laisse l'état d'avant dans la dernière version", async () => {
		const before = { [DINNER]: "deux", [NIGHT]: "trois" };
		for (const [path, content] of Object.entries(before)) {
			project.write(path, content);
		}
		const result = await restore(
			null,
			first,
			changedDuring(() => project.write(NIGHT, "changé")),
		);
		expect(result).toMatchObject({ status: "error", partial: true });
		expect(await titles()).toEqual(["Sauvegarde", "Première"]);
		expect(show("HEAD", DINNER)).toBe("deux");
		expect(show("HEAD", NIGHT)).toBe("trois");
		// Un second essai garde aussi le changement, puis termine.
		expect(await restore(null)).toMatchObject({ status: "done" });
		expect(show("HEAD^", NIGHT)).toBe("changé");
	});

	it("ne commence pas si la sauvegarde est impossible", async () => {
		project.write(DINNER, "deux");
		project.write(".git/MERGE_HEAD", "x");
		expect(await restore(null)).toMatchObject({
			code: "repositoryBusy",
			partial: false,
		});
		expect(project.read(DINNER)).toBe("deux");
	});

	it("garde le résultat si la version finale ne peut pas être créée", async () => {
		project.write(DINNER, "deux");
		const result = await restore(DINNER, first, {
			...gitService,
			createSnapshot: (root, options) =>
				options.title === "Restauration"
					? Promise.reject(new Error("panne"))
					: gitService.createSnapshot(root, options),
		});
		expect(result).toMatchObject({ status: "done", recorded: false });
		expect(project.read(DINNER)).toBe(BASE_FILES[DINNER]);
	});
});

describe("chemins dangereux", () => {
	it("ne suit pas un lien posé dans le projet", async () => {
		const outside = join(project.parent, "dehors");
		mkdirSync(outside);
		writeFileSync(join(outside, "alice.md"), "dehors");
		project.remove("notes/characters");
		symlinkSync(outside, join(project.root, "notes/characters"), "junction");
		const result = await restore("notes/characters/alice.md");
		expect(result).toMatchObject({ code: "unsafePath" });
		expect(readdirSync(outside)).toEqual(["alice.md"]);
	});

	it("n'écrit rien d'une version qui contient un chemin piégé", async () => {
		const blob = project.git("rev-parse", `${first}:${DINNER}`);
		const entry = project.git("rev-parse", `${first}:roman.passage`);
		// Arbre fabriqué à la main : notes/\..\evil.md, que Windows suivrait.
		const notes = project.makeTree(`100644 blob ${blob}\t..\\..\\evil.md`);
		const tree = project.makeTree(
			`040000 tree ${notes}\tnotes`,
			`100644 blob ${entry}\troman.passage`,
		);
		const version = project.git("commit-tree", "-m", "piège", tree);
		const before = project.list();
		expect(await restore(null, version)).toMatchObject({ code: "unsafePath" });
		expect(project.list()).toEqual(before);
		expect(existsSync(join(project.parent, "evil.md"))).toBe(false);
	});

	it.each([
		"../x.md",
		"books/../../x.md",
		"books//x.md",
		"books/a\\..\\x.md",
		"books/.git/x.md",
		"books/.GIT/x.md",
		"books/.git./x.md",
		"books/.git /x.md",
		"books/.git::$INDEX_ALLOCATION/x.md",
		"books/git~1/x.md",
		"books/.g\u200cit/x.md",
		"books/.passage/x.md",
		"books/a\0.md",
		"/books/x.md",
		"ailleurs/x.md",
		"README.md",
	])("refuse %j", (path) => {
		expect(() => assertSafePath(path, false)).toThrow();
	});

	it.each([
		"books/b1/con.md",
		"books/b1/a:b.md",
		"books/b1/a?.md",
		"books/b1./a.md",
		"notes/x/a.md ",
	])("refuse %j sous Windows seulement", (path) => {
		expect(() => assertSafePath(path, true)).toThrow();
		expect(() => assertSafePath(path, false)).not.toThrow();
	});

	it("accepte les fichiers d'un projet", () => {
		for (const path of [
			...Object.keys(BASE_FILES),
			".gitignore",
			"books/b1/partie/Été 1.md",
			"notes/x/L'ami….md",
		]) {
			expect(() => assertSafePath(path, true)).not.toThrow();
			expect(isProjectPath(path)).toBe(true);
		}
	});
});

describe("contenu d'une version", () => {
	it("nomme ce qui a changé par son titre", async () => {
		project.write(DINNER, doc("Le souper", "x"));
		project.remove(NIGHT);
		project.write(
			"books/b1/manuscript.yaml",
			"title: Tome un\nstory: []\ntrash: []\n",
		);
		await create("Seconde");
		const { versions } = await gitService.listVersions(project.root, null, 1);
		const [version] = await describeVersions(
			gitService,
			project.root,
			versions,
		);
		expect(version).toMatchObject({
			title: "Seconde",
			total: 3,
			changes: [
				{ kind: "document", title: "Le souper", deleted: false },
				{ kind: "document", title: "La nuit", deleted: true },
				{ kind: "structure", title: "Tome un", deleted: false },
			],
		});
	});

	it("range les documents comme ils l'étaient", async () => {
		project.write("books/b1/cccccccc.md", doc("Oublié", "x"));
		project.write("books/b1/dddddddd.md", doc("Jeté", "x"));
		project.write(
			"books/b1/manuscript.yaml",
			"title: Tome 1\nstory:\n  - id: bbbbbbbb\n    children:\n      - id: aaaaaaaa\ntrash:\n  - id: dddddddd\n",
		);
		const id = await create("x");
		project.remove("books");
		const sections = await readVersionSections(gitService, project.root, id);
		expect(
			sections.map(({ kind, title, documents }) => [
				kind,
				title,
				documents.map(({ title, depth }) => `${depth} ${title}`),
			]),
		).toEqual([
			["book", "Tome 1", ["0 La nuit", "1 Le dîner"]],
			["unclassified", "Tome 1", ["0 Oublié"]],
			["trash", "Tome 1", ["0 Jeté"]],
			["category", "Personnages", ["0 Alice"]],
		]);
	});

	it("range les tomes dans leur ordre, ceux hors de l'ordre à la fin", async () => {
		for (const name of ["a0", "b2"]) {
			project.write(
				`books/${name}/manuscript.yaml`,
				`title: ${name}\nstory:\n  - id: x\n`,
			);
			project.write(`books/${name}/x.md`, doc("X", "x"));
		}
		project.write("roman.passage", "books:\n  - b2\n  - perdu\n  - B1\n");
		const id = await create("x");
		const sections = await readVersionSections(gitService, project.root, id);
		expect(
			sections.filter(({ kind }) => kind === "book").map(({ title }) => title),
		).toEqual(["b2", "Tome 1", "a0"]);
	});

	it("lit le fichier d'un document, et lui seul", async () => {
		const read = (path: string) =>
			readVersionText(gitService, project.root, first, path);
		expect(await read(DINNER)).toBe(doc("Le dîner", "Un."));
		await expect(read("roman.passage")).rejects.toThrow();
		expect(await read("books/b1/absent.md")).toBeNull();
	});
});

describe("withRetry", () => {
	const locked = Object.assign(new Error("occupé"), { code: "EBUSY" });

	it("attend un fichier retenu un instant sous Windows", async () => {
		const task = vi
			.fn<() => Promise<string>>()
			.mockRejectedValueOnce(locked)
			.mockResolvedValue("ok");
		expect(await withRetry(task, true)).toBe("ok");
		expect(task).toHaveBeenCalledTimes(2);
	});

	it("n'insiste pas sur une autre erreur, ni ailleurs", async () => {
		const other = vi.fn().mockRejectedValue(new Error("autre"));
		await expect(withRetry(other, true)).rejects.toThrow("autre");
		const task = vi.fn().mockRejectedValue(locked);
		await expect(withRetry(task, false)).rejects.toThrow("occupé");
		expect(task).toHaveBeenCalledTimes(1);
	});
});
