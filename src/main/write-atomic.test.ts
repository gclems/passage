import { mkdtemp, readdir, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { afterEach, beforeEach, expect, it, vi } from "vitest";

import { writeAtomic } from "./write-atomic";

const mkdirFailure = vi.hoisted(() => ({ code: "" }));

vi.mock("node:fs/promises", async (importOriginal) => {
	const fs = await importOriginal<typeof import("node:fs/promises")>();
	return {
		...fs,
		mkdir: (...args: Parameters<typeof fs.mkdir>) =>
			mkdirFailure.code
				? Promise.reject(Object.assign(new Error("mkdir"), mkdirFailure))
				: fs.mkdir(...args),
	};
});

let dir: string;

beforeEach(async () => {
	mkdirFailure.code = "";
	dir = await mkdtemp(join(tmpdir(), "passage-atomique-"));
});

afterEach(() => rm(dir, { recursive: true, force: true }));

it("crée les dossiers manquants", async () => {
	const file = join(dir, "a", "b", "c.txt");
	await writeAtomic(file, "texte");
	expect(await readFile(file, "utf8")).toBe("texte");
	expect(await readdir(join(dir, "a", "b"))).toEqual(["c.txt"]);
});

it("écrit à la racine d'un lecteur Windows, que mkdir refuse", async () => {
	mkdirFailure.code = "EPERM";
	await writeAtomic(join(dir, "Livre.docx"), "texte");
	expect(await readFile(join(dir, "Livre.docx"), "utf8")).toBe("texte");
	// Un dossier vraiment impossible à créer reste une erreur.
	await expect(writeAtomic(join(dir, "x", "y"), "")).rejects.toMatchObject({
		code: "EPERM",
	});
});
