import type { Dirent } from "node:fs";
import type * as fs from "node:fs/promises";
import { join } from "node:path";

import { afterEach, beforeEach, expect, it, vi } from "vitest";

import type { FsNode, FsRoot } from "../preload/project-fs";
import { listDirectory } from "./list-directory";
import { setupProjectFsIpc } from "./project-fs";
import { gitService } from "./versions/git-service";
import {
	BASE_FILES,
	createTestProject,
	type TestProject,
} from "./versions/test-project";

type Handler = (event: unknown, ...args: unknown[]) => Promise<unknown>;

const { handlers, marked } = vi.hoisted(() => ({
	handlers: new Map<string, unknown>(),
	/** Noms que readdir annonce comme des liens, comme Windows dans OneDrive. */
	marked: new Set<string>(),
}));

vi.mock("electron", () => ({
	ipcMain: {
		handle: (channel: string, handler: unknown) =>
			handlers.set(channel, handler),
	},
}));
vi.mock("./recent-projects", () => ({
	addRecentProject: async () => undefined,
}));
vi.mock("node:fs/promises", async (importOriginal) => {
	const original = await importOriginal<typeof fs>();
	const readdir = async (...args: unknown[]) => {
		const entries = await (
			original.readdir as unknown as (...args: unknown[]) => Promise<Dirent[]>
		)(...args);
		for (const entry of entries) {
			if (marked.has(entry.name)) {
				entry.isSymbolicLink = () => true;
				entry.isDirectory = () => false;
				entry.isFile = () => false;
			}
		}
		return entries;
	};
	return { ...original, readdir };
});

let project: TestProject;

beforeEach(() => {
	project = createTestProject(BASE_FILES);
});

afterEach(() => {
	marked.clear();
	project.cleanup();
});

const snapshot = () =>
	gitService.createSnapshot(project.root, { title: "Version", author: null });

it.each(["books", "b1", "bbbbbbbb.md", "roman.passage"])(
	"une version garde %s, marqué par OneDrive",
	async (name) => {
		const { id, files } = await snapshot();
		marked.add(name);
		expect(await snapshot()).toEqual({ id: null, files, excluded: [] });
		project.write("books/b1/bbbbbbbb.md", "changé");
		const next = await snapshot();
		expect(next.id).not.toBe(id);
		expect([...next.files.keys()].sort()).toEqual(
			Object.keys(BASE_FILES).sort(),
		);
	},
);

it("accepte des objets marqués, mais refuse un vrai lien en dessous", async () => {
	const { files } = await snapshot();
	const names = [...files.values()].map((blob) => blob.slice(0, 2));
	for (const name of names) marked.add(name);
	project.write("books/b1/bbbbbbbb.md", "changé");
	expect((await snapshot()).id).not.toBeNull();

	const { symlink } = await import("node:fs/promises");
	await symlink(
		project.parent,
		join(project.root, ".git/objects", names[0], "lien"),
		"junction",
	);
	await expect(snapshot()).rejects.toMatchObject({
		code: "unsupportedRepository",
	});
});

it("l'arbre et la liste d'un dossier gardent ce qui est marqué", async () => {
	const event = {
		sender: {
			id: 1,
			once: () => undefined,
			isDestroyed: () => false,
			send: () => undefined,
		},
	};
	const call = (name: string, ...args: unknown[]) =>
		(handlers.get(`projectFs:${name}`) as Handler)(event, ...args);
	const files = ({ children }: FsRoot | (FsNode & { kind: "directory" })) =>
		children.flatMap((node): string[] =>
			node.kind === "directory" ? files(node) : [node.path],
		);
	for (const name of ["books", "b1", "bbbbbbbb.md"]) marked.add(name);

	setupProjectFsIpc();
	const tree = await call("open", join(project.root, "roman.passage"));
	await call("close");
	expect(files(tree as FsRoot).sort()).toEqual(Object.keys(BASE_FILES).sort());
	const listed = await listDirectory(project.root);
	expect(
		listed.filter((entry) => !entry.isDirectory).map(({ path }) => path),
	).toEqual(Object.keys(BASE_FILES).sort());
});
