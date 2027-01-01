import { createHash } from "node:crypto";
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

import { afterEach, beforeEach, expect, it, vi } from "vitest";

import {
	type Download,
	type InstallOptions,
	installPandoc,
	isPandocDamaged,
	isPandocInstalled,
} from "./install-pandoc";
import type { PandocRelease } from "./pandoc-release";
import { makeTarGz } from "./test-archives";

/** Fichier dont l'ouverture est refusée, comme par un antivirus. */
const locked = vi.hoisted(() => ({ path: "" }));

vi.mock("node:fs/promises", async (importOriginal) => {
	const fs = await importOriginal<typeof import("node:fs/promises")>();
	return {
		...fs,
		open: (...args: Parameters<typeof fs.open>) =>
			args[0] === locked.path
				? Promise.reject(Object.assign(new Error("open"), { code: "EBUSY" }))
				: fs.open(...args),
	};
});

const ARCHIVE = makeTarGz([
	{ name: "p/bin/pandoc", content: "exécutable" },
	{ name: "p/COPYING", content: "licence" },
]);
const release: PandocRelease = {
	url: "https://example.org/pandoc.tar.gz",
	sha256: createHash("sha256").update(ARCHIVE).digest("hex"),
	size: ARCHIVE.length,
	archive: "tar.gz",
	executable: "p/bin/pandoc",
	licenses: ["p/COPYING"],
};

let root: string;
let directory: string;

beforeEach(async () => {
	locked.path = "";
	root = join(await mkdtemp(join(tmpdir(), "passage-pandoc-")), "pandoc");
	directory = join(root, "3.15");
});

afterEach(() => rm(join(root, ".."), { recursive: true, force: true }));

const serve =
	(content: Uint8Array<ArrayBuffer>): Download =>
	async () =>
		new Response(content);

function install(options: Partial<InstallOptions> = {}): Promise<void> {
	return installPandoc({
		release,
		directory,
		download: serve(ARCHIVE as Uint8Array<ArrayBuffer>),
		signal: new AbortController().signal,
		onDownload: () => undefined,
		onInstall: () => undefined,
		...options,
	});
}

/** Ni installation, ni fichier temporaire. */
async function expectNothingInstalled(): Promise<void> {
	expect(await readdir(root)).toEqual([]);
	expect(await isPandocInstalled(directory, release)).toBe(false);
}

it("télécharge, vérifie et installe l'exécutable et sa licence", async () => {
	const onDownload = vi.fn();
	const onInstall = vi.fn();
	await install({ onDownload, onInstall });
	expect(await isPandocInstalled(directory, release)).toBe(true);
	expect((await readdir(directory)).sort()).toEqual([
		"COPYING",
		"fingerprint.json",
		"pandoc",
	]);
	expect(await readFile(join(directory, "pandoc"), "utf8")).toBe("exécutable");
	expect(await readdir(root)).toEqual(["3.15"]);
	expect(onDownload).toHaveBeenLastCalledWith(ARCHIVE.length);
	expect(onInstall).toHaveBeenCalledOnce();
});

it("refuse et supprime un fichier d'empreinte différente", async () => {
	const altered = Uint8Array.from(ARCHIVE);
	altered[altered.length - 1] ^= 1;
	const onInstall = vi.fn();
	await expect(
		install({ download: serve(altered), onInstall }),
	).rejects.toMatchObject({ code: "checksum" });
	// Jamais extrait.
	expect(onInstall).not.toHaveBeenCalled();
	await expectNothingInstalled();
});

it("arrête un téléchargement plus long que prévu", async () => {
	let sent = 0;
	const endless = new ReadableStream({
		pull(controller) {
			sent++;
			controller.enqueue(new Uint8Array(100));
		},
	});
	await expect(
		install({ download: async () => new Response(endless) }),
	).rejects.toMatchObject({ code: "checksum" });
	expect(sent).toBeLessThan(20);
	await expectNothingInstalled();
});

it.each<[string, Download]>([
	["hors ligne", () => Promise.reject(new Error("net::ERR_NAME_NOT_RESOLVED"))],
	["refusé", async () => new Response("non", { status: 403 })],
	["interrompu", serve(Uint8Array.from(ARCHIVE.subarray(0, 50)))],
	[
		"bloqué",
		async () =>
			new Response(
				new ReadableStream({ pull: () => new Promise(() => undefined) }),
			),
	],
])(
	"signale une erreur de réseau, et peut réessayer : %s",
	async (_, download) => {
		await expect(install({ download, stallMs: 50 })).rejects.toMatchObject({
			code: "network",
		});
		await expectNothingInstalled();
		await install();
		expect(await isPandocInstalled(directory, release)).toBe(true);
	},
);

it("s'annule, même si la connexion ne répond plus", async () => {
	const controller = new AbortController();
	const installation = install({
		signal: controller.signal,
		download: () => new Promise(() => undefined),
	});
	setTimeout(() => controller.abort(), 20);
	await expect(installation).rejects.toThrow("abort");
	await expectNothingInstalled();
});

it("ne laisse rien si l'extraction échoue", async () => {
	await expect(
		install({ release: { ...release, licenses: ["p/absent"] } }),
	).rejects.toThrow("Absent");
	await expectNothingInstalled();
});

it("remplace une installation abîmée et les anciennes versions", async () => {
	await mkdir(directory, { recursive: true });
	await writeFile(join(directory, "COPYING"), "reste");
	await mkdir(join(root, "3.1"));
	await mkdir(join(root, ".0.passage-tmp"));
	await install();
	expect(await readdir(root)).toEqual(["3.15"]);
	expect(await isPandocInstalled(directory, release)).toBe(true);
});

it("accepte deux installations en même temps", async () => {
	await Promise.all([install(), install()]);
	expect(await readdir(root)).toEqual(["3.15"]);
	expect(await isPandocInstalled(directory, release)).toBe(true);
});

it("ne croit abîmé qu'un exécutable absent ou différent", async () => {
	vi.spyOn(console, "error").mockImplementation(() => undefined);
	await install();
	const executable = join(directory, "pandoc");
	expect(await isPandocDamaged(directory, release)).toBe(false);
	await writeFile(executable, "altéré");
	expect(await isPandocDamaged(directory, release)).toBe(true);
	// Illisible : on n'en sait rien.
	locked.path = executable;
	expect(await isPandocDamaged(directory, release)).toBe(false);
	locked.path = "";
	await rm(executable);
	expect(await isPandocDamaged(directory, release)).toBe(true);
});
