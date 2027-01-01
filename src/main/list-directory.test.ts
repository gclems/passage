import { mkdir, mkdtemp, rm, symlink, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { afterEach, beforeEach, expect, it } from "vitest";

import { listDirectory } from "./list-directory";

let root: string;

beforeEach(async () => {
	root = await mkdtemp(join(tmpdir(), "passage-list-"));
});

afterEach(() => rm(root, { recursive: true, force: true }));

it("liste tout, sans suivre les liens", async () => {
	await mkdir(join(root, "sous", ".git"), { recursive: true });
	await writeFile(join(root, "a.md"), "a");
	await writeFile(join(root, ".DS_Store"), "");
	await writeFile(join(root, "sous", ".cache"), "");
	await writeFile(join(root, "sous", ".git", "photo.jpg"), "");
	await symlink(root, join(root, "lien"));
	const entries = await listDirectory(root);
	expect(entries.map(({ path }) => path)).toEqual([
		"a.md",
		"lien",
		"sous",
		"sous/.cache",
		"sous/.git",
		"sous/.git/photo.jpg",
	]);
	expect(
		entries.filter((entry) => entry.isDirectory).map(({ path }) => path),
	).toEqual(["sous", "sous/.git"]);
});

it("change de version avec le contenu d'un fichier", async () => {
	await writeFile(join(root, "a.md"), "a");
	const before = await listDirectory(root);
	expect(await listDirectory(root)).toEqual(before);
	await writeFile(join(root, "a.md"), "ab");
	expect(await listDirectory(root)).not.toEqual(before);
});

it("échoue si le dossier n'existe pas", async () => {
	await expect(listDirectory(join(root, "x"))).rejects.toThrow("ENOENT");
});
