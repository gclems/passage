import { existsSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { afterEach, beforeEach, expect, it, vi } from "vitest";

import { setupProjectFsIpc } from "./project-fs";
import { runExclusive } from "./project-queue";

type Handler = (event: unknown, ...args: unknown[]) => Promise<unknown>;

const { handlers, trashItem } = vi.hoisted(() => ({
	handlers: new Map<string, unknown>(),
	trashItem: vi.fn(async (_path: string) => undefined),
}));

vi.mock("electron", () => ({
	ipcMain: {
		handle: (channel: string, handler: unknown) =>
			handlers.set(channel, handler),
	},
	shell: { trashItem },
}));
vi.mock("./recent-projects", () => ({
	addRecentProject: async () => undefined,
}));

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

let root: string;

beforeEach(async () => {
	root = mkdtempSync(join(tmpdir(), "passage-fs-"));
	writeFileSync(join(root, "roman.passage"), "format: 1\n");
	writeFileSync(join(root, "a.md"), "a");
	trashItem.mockClear();
	setupProjectFsIpc();
	await call("open", join(root, "roman.passage"));
});

afterEach(async () => {
	await call("close");
	rmSync(root, { recursive: true, force: true });
});

const isThere = (name: string) => () => existsSync(join(root, name));

it.each<[string, string[], () => boolean]>([
	["writeFile", ["b.md", "b"], isThere("b.md")],
	["createFile", ["b.md", "b"], isThere("b.md")],
	["createDirectory", ["b"], isThere("b")],
	["rename", ["a.md", "b.md"], isThere("b.md")],
	["delete", ["a.md"], () => trashItem.mock.calls.length > 0],
])(
	"%s attend la fin d'une restauration, même la fenêtre fermée",
	async (name, args, isDone) => {
		let finish: () => void = () => undefined;
		const restoring = runExclusive(
			root,
			() =>
				new Promise<void>((resolve) => {
					finish = resolve;
				}),
		);
		const writing = call(name, ...args);
		await call("close");
		// Bien plus qu'il n'en faut à une écriture qui n'attendrait pas.
		await new Promise((resolve) => setTimeout(resolve, 50));
		expect(isDone()).toBe(false);
		finish();
		await Promise.all([restoring, writing]);
		expect(isDone()).toBe(true);
	},
);
