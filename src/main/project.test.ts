import {
	mkdir,
	mkdtemp,
	readdir,
	readFile,
	rm,
	writeFile,
} from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { type ManuscriptEntry, parseManuscript } from "@shared/manuscript";
import { parseMarkdown } from "@shared/markdown/front-matter";
import { projectFsErrorCode } from "@shared/project-fs-error";
import type { WebContents } from "electron";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { NewProjectResult } from "../preload/project";

const { handlers, addRecentProject } = vi.hoisted(() => ({
	handlers: new Map<string, (...args: unknown[]) => unknown>(),
	addRecentProject: vi.fn(async () => undefined),
}));
vi.mock("electron", () => ({
	app: { getAppPath: () => process.cwd() },
	ipcMain: {
		handle: (channel: string, listener: (...args: unknown[]) => unknown) =>
			handlers.set(channel, listener),
	},
	shell: {},
}));
vi.mock("./locale", () => ({
	i18n: { t: (key: string) => `t ${key}`, language: "fr" },
}));
vi.mock("./recent-projects", () => ({ addRecentProject }));

const { setupProjectIpc } = await import("./project");
const { setupProjectFsIpc, writeProjectLanguage } = await import(
	"./project-fs"
);
setupProjectIpc();
setupProjectFsIpc();

const event = {
	sender: {
		id: 1,
		once: () => undefined,
		isDestroyed: () => false,
		send: vi.fn(),
	},
};
const invoke = (channel: string, ...args: unknown[]) =>
	handlers.get(channel)?.(event, ...args);

let root: string;

beforeEach(async () => {
	root = await mkdtemp(join(tmpdir(), "passage-project-"));
	addRecentProject.mockClear();
});

afterEach(async () => {
	await invoke("projectFs:close");
	await rm(root, { recursive: true, force: true });
});

it("crée un projet au format attendu", async () => {
	const result = (await invoke("project:create", {
		title: "Mon livre : essai",
		path: root,
	})) as NewProjectResult;
	if (!result.ok) throw new Error(JSON.stringify(result.errors));
	expect(await readFile(result.projectPath, "utf8")).toBe(
		[
			"format: 1",
			'title: "Mon livre : essai"',
			"language: fr",
			"books:",
			"  - book1",
			"",
		].join("\n"),
	);

	const project = join(root, "Mon livre essai");
	const book = join(project, "books", "book1");
	const content = await readFile(join(book, "manuscript.yaml"), "utf8");
	const { title, story, trash } = parseManuscript(content);
	expect(title).toBe("Mon livre : essai");
	expect(trash).toEqual([]);
	expect(content).toContain(" # t template.chapter1\n");

	const ids = (entries: ManuscriptEntry[]): string[] =>
		entries.flatMap(({ id, children }) => [id, ...ids(children)]);
	const [chapter, scene] = ids(story);
	expect(story).toEqual([
		{ id: chapter, children: [{ id: scene, children: [] }] },
	]);
	for (const id of [chapter, scene]) expect(id).toMatch(/^[a-z0-9]{8}$/);
	expect((await readdir(book)).sort()).toEqual(
		[`${chapter}.md`, `${scene}.md`, "manuscript.yaml"].sort(),
	);
	const { meta } = parseMarkdown(
		await readFile(join(book, `${scene}.md`), "utf8"),
	);
	expect(meta.toJS()).toEqual({ type: "scene", title: "t template.scene1" });

	const characters = join(project, "notes", "characters");
	expect(await readdir(characters)).toEqual([
		"config.yaml",
		"main-character.md",
	]);
	expect(await readFile(join(characters, "config.yaml"), "utf8")).toBe(
		"title: t template.notes.characters\n",
	);
});

it("refuse un projet d'un format plus récent, sans rien écrire", async () => {
	const file = join(root, "a.passage");
	await writeFile(file, "format: 2\ntitle: A\n");
	const error = await Promise.resolve(invoke("projectFs:open", file)).catch(
		(error: unknown) => error,
	);
	expect(projectFsErrorCode(error)).toBe("newerFormat");
	expect(addRecentProject).not.toHaveBeenCalled();
	expect(await readdir(root)).toEqual(["a.passage"]);
	// Le projet n'est pas ouvert : aucune lecture possible non plus.
	await expect(invoke("projectFs:readTree")).rejects.toThrow("noProject");
});

it.each(["format: 1\n", "title: A\n", "format: deux\n", "title: [\n"])(
	"ouvre un projet sans le réécrire : %j",
	async (content) => {
		const file = join(root, "a.passage");
		const manuscript = join(root, "books", "b", "manuscript.yaml");
		await mkdir(join(root, "books", "b"), { recursive: true });
		await writeFile(file, content);
		await writeFile(manuscript, "structuration:\n  - chapter1.md\n");
		await invoke("projectFs:open", file);
		expect(addRecentProject).toHaveBeenCalledWith(file);
		expect(await readFile(file, "utf8")).toBe(content);
		expect(await readFile(manuscript, "utf8")).toBe(
			"structuration:\n  - chapter1.md\n",
		);
	},
);

describe("langue du texte", () => {
	const write = (language: string) =>
		writeProjectLanguage(event.sender as unknown as WebContents, language);

	it("relit le fichier juste avant, et garde le reste", async () => {
		const file = join(root, "a.passage");
		await writeFile(file, "title: A\n");
		await invoke("projectFs:open", file);
		await writeFile(
			file,
			"# moi\r\ntitle: B # b\r\nlanguage: de\r\nx: [1]\r\n",
		);
		event.sender.send.mockClear();
		await write("fr");
		expect(await readFile(file, "utf8")).toBe(
			"# moi\r\ntitle: B # b\r\nlanguage: fr\r\nx: [1]\r\n",
		);
		expect(event.sender.send).toHaveBeenCalledWith(
			"projectFs:changed",
			expect.objectContaining({ path: "" }),
		);
	});

	it("n'écrit rien dans un fichier invalide", async () => {
		const file = join(root, "a.passage");
		await writeFile(file, "title: [\n");
		await invoke("projectFs:open", file);
		await expect(write("fr")).rejects.toThrow();
		expect(await readFile(file, "utf8")).toBe("title: [\n");
	});

	it("n'échoue pas si seul l'arbre n'a pas pu être renvoyé", async () => {
		const file = join(root, "a.passage");
		await writeFile(file, "title: A\n");
		await invoke("projectFs:open", file);
		const log = vi.spyOn(console, "error").mockReturnValue(undefined);
		event.sender.send.mockImplementationOnce(() => {
			throw new Error("arbre illisible");
		});
		await write("fr");
		expect(await readFile(file, "utf8")).toBe("language: fr\ntitle: A\n");
		expect(log).toHaveBeenCalledOnce();
		log.mockRestore();
	});

	it("échoue sans projet ouvert", async () => {
		await expect(write("fr")).rejects.toThrow("noProject");
	});
});
