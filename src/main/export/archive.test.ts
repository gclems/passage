import {
	mkdtemp,
	readdir,
	readFile,
	rm,
	stat,
	symlink,
	writeFile,
} from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { extractFile } from "./archive";
import { makeTarGz, makeZip } from "./test-archives";

let dir: string;
let archive: string;
let target: string;

beforeEach(async () => {
	dir = await mkdtemp(join(tmpdir(), "passage-archive-"));
	archive = join(dir, "archive");
	target = join(dir, "cible");
});

afterEach(() => rm(dir, { recursive: true, force: true }));

const LONG = "contenu ".repeat(200_000);

describe.each([
	[
		"zip" as const,
		(items: { name: string; content: string }[]) => makeZip(items),
	],
	["tar.gz" as const, makeTarGz],
])("%s", (format, make) => {
	it("n'extrait que le fichier demandé", async () => {
		await writeFile(
			archive,
			make([
				{ name: "../evade", content: "non" },
				{ name: "/tmp/passage-absolu", content: "non" },
				{ name: "p/autre", content: "x".repeat(513) },
				{ name: "p/bin/pandoc", content: LONG },
				{ name: "p/fin", content: "fin" },
			]),
		);
		await extractFile(archive, format, "p/bin/pandoc", target, 0o755);
		expect(await readFile(target, "utf8")).toBe(LONG);
		expect((await readdir(dir)).sort()).toEqual(["archive", "cible"]);
		if (process.platform !== "win32") {
			expect((await stat(target)).mode & 0o777).toBe(0o755);
		}
	});

	it("refuse un fichier absent ou une archive abîmée", async () => {
		const content = make([{ name: "a", content: LONG }]);
		await writeFile(archive, content);
		await expect(extractFile(archive, format, "b", target)).rejects.toThrow(
			"Absent",
		);
		await writeFile(archive, content.subarray(0, content.length / 2));
		await expect(extractFile(archive, format, "a", target)).rejects.toThrow();
		await writeFile(archive, "pas une archive, mais alors pas du tout");
		await expect(
			extractFile(archive, format, "a", join(dir, "c")),
		).rejects.toThrow();
	});

	it("n'écrit pas à travers un lien déjà présent", async () => {
		const victim = join(dir, "victime");
		await writeFile(victim, "intacte");
		await symlink(victim, target);
		await writeFile(archive, make([{ name: "a", content: "x" }]));
		await expect(extractFile(archive, format, "a", target)).rejects.toThrow(
			"EEXIST",
		);
		expect(await readFile(victim, "utf8")).toBe("intacte");
	});
});

it("zip : refuse un lien, une taille ou une somme fausses", async () => {
	const cases = [
		{ name: "a", content: "/etc/passwd", mode: 0o120777 },
		{ name: "a", content: LONG, size: 10 },
		{ name: "a", content: "court", size: 1000 },
		{ name: "a", content: "altéré", crc: 1 },
	];
	for (const [index, item] of cases.entries()) {
		await writeFile(archive, makeZip([item]));
		await expect(
			extractFile(archive, "zip", "a", `${target}${index}`),
		).rejects.toThrow(/^(Absent de l'archive|Archive)/);
	}
});

it("zip : lit un contenu non compressé", async () => {
	await writeFile(
		archive,
		makeZip([{ name: "a", content: "été", stored: true }]),
	);
	await extractFile(archive, "zip", "a", target);
	expect(await readFile(target, "utf8")).toBe("été");
});

it("tar.gz : refuse un lien ou un fichier en double", async () => {
	for (const type of ["1", "2", "5"]) {
		await writeFile(
			archive,
			makeTarGz([{ name: "a", type, link: "/etc/passwd" }]),
		);
		await expect(
			extractFile(archive, "tar.gz", "a", `${target}${type}`),
		).rejects.toThrow("inattendu");
	}
	await writeFile(
		archive,
		makeTarGz([
			{ name: "a", content: "1" },
			{ name: "a", content: "2" },
		]),
	);
	await expect(extractFile(archive, "tar.gz", "a", target)).rejects.toThrow(
		"inattendu",
	);
});
