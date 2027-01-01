import { mkdtemp, readdir, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { afterEach, beforeEach, expect, it, vi } from "vitest";

import { toExportError } from "./export-error";
import { writeTarget } from "./write-target";

const failure = vi.hoisted(() => ({ code: "" }));

vi.mock("node:fs/promises", async (importOriginal) => {
	const fs = await importOriginal<typeof import("node:fs/promises")>();
	const fail = (syscall: string) =>
		Promise.reject(
			Object.assign(new Error(syscall), { code: failure.code, syscall }),
		);
	return {
		...fs,
		// Comme Windows quand le fichier est ouvert dans Word.
		rename: (from: string, to: string) =>
			failure.code ? fail("rename") : fs.rename(from, to),
	};
});

let dir: string;
let target: string;

beforeEach(async () => {
	dir = await mkdtemp(join(tmpdir(), "passage-cible-"));
	target = join(dir, "Mon livre.docx");
	failure.code = "";
});

afterEach(() => rm(dir, { recursive: true, force: true }));

it("remplace le fichier par les octets donnés", async () => {
	await writeFile(target, "ancien");
	await writeTarget(target, Uint8Array.from([0, 255]));
	expect([...(await readFile(target))]).toEqual([0, 255]);
});

it.each(["EBUSY", "EPERM", "EACCES"])(
	"signale un fichier ouvert ailleurs et le laisse intact : %s",
	async (code) => {
		await writeFile(target, "ancien");
		failure.code = code;
		await expect(writeTarget(target, new Uint8Array(3))).rejects.toMatchObject({
			code: "fileInUse",
		});
		expect(await readFile(target, "utf8")).toBe("ancien");
		expect(await readdir(dir)).toEqual(["Mon livre.docx"]);
	},
);

it("distingue les autres erreurs", async () => {
	failure.code = "EPERM";
	const error = await writeTarget(target, new Uint8Array(3)).catch((e) => e);
	expect(toExportError(error).code).toBe("permissionDenied");
	expect(toExportError({ code: "ENOSPC" }).code).toBe("diskFull");
	expect(toExportError(new Error("?")).code).toBe("unknown");
});
