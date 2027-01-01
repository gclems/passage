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

import { afterEach, beforeEach, expect, it } from "vitest";

import { listDrafts, removeDraft, writeDraft } from "./drafts";

let root: string;

beforeEach(async () => {
	root = await mkdtemp(join(tmpdir(), "passage-drafts-"));
});

afterEach(() => rm(root, { recursive: true, force: true }));

it("écrit, liste et supprime un brouillon", async () => {
	expect(await listDrafts(root)).toEqual([]);
	await writeDraft(root, "abc-1", "un");
	await writeDraft(root, "abc-1", "deux");
	expect(await listDrafts(root)).toEqual([{ id: "abc-1", content: "deux" }]);
	await removeDraft(root, "abc-1");
	await removeDraft(root, "abc-1");
	expect(await listDrafts(root)).toEqual([]);
});

it("exclut le dossier local de Git, sans toucher à un .gitignore existant", async () => {
	const gitignore = join(root, ".passage", ".gitignore");
	await writeDraft(root, "a", "");
	expect(await readFile(gitignore, "utf8")).toBe("*\n");
	await writeFile(gitignore, "perso\n");
	await writeDraft(root, "a", "");
	expect(await readFile(gitignore, "utf8")).toBe("perso\n");
});

it("refuse un identifiant qui sortirait du dossier", async () => {
	for (const id of ["../x", "a/b", "a\\b", "..", "", null]) {
		await expect(writeDraft(root, id, "")).rejects.toThrow("invalidPath");
		await expect(removeDraft(root, id)).rejects.toThrow("invalidPath");
	}
	expect(await readdir(root)).toEqual([]);
});

it("ignore ce qui n'est pas un brouillon ou ne se lit pas", async () => {
	await writeDraft(root, "bon", "ok");
	const dir = join(root, ".passage", "recovery");
	await writeFile(join(dir, "note.txt"), "");
	await mkdir(join(dir, "dossier.json"));
	expect(await listDrafts(root)).toEqual([{ id: "bon", content: "ok" }]);
});
