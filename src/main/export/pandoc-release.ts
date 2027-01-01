// Version de Pandoc utilisée pour les exports, figée : une autre pourrait
// donner un autre résultat. Pour en changer, télécharger les cinq archives,
// calculer leur empreinte, la recouper avec une source indépendante
// (conda-forge/pandoc-feedstock), et lancer le test d'intégration
// (src/main/export/pandoc.integration.test.ts).

export const PANDOC_VERSION = "3.15";

export type PandocRelease = {
	url: string;
	/** Empreinte SHA-256 de l'archive. */
	sha256: string;
	/** Taille de l'archive, en octets. */
	size: number;
	archive: "zip" | "tar.gz";
	/** Chemin exact de l'exécutable dans l'archive. */
	executable: string;
	/** Chemins exacts des textes de licence. Seule l'archive Windows en a. */
	licenses: string[];
};

function release(
	suffix: string,
	sha256: string,
	size: number,
	executable: string,
	licenses: string[] = [],
): PandocRelease {
	return {
		url: `https://github.com/jgm/pandoc/releases/download/${PANDOC_VERSION}/pandoc-${PANDOC_VERSION}-${suffix}`,
		sha256,
		size,
		archive: suffix.endsWith(".zip") ? "zip" : "tar.gz",
		executable,
		licenses,
	};
}

const DIRECTORY = `pandoc-${PANDOC_VERSION}`;

/** Par `${process.platform}-${process.arch}`. */
const RELEASES: Record<string, PandocRelease | undefined> = {
	"win32-x64": release(
		"windows-x86_64.zip",
		"e2a4ef90759932b574f4e4afcf624b7f8b9b14cbba8744e86266a9096d351247",
		46_261_717,
		`${DIRECTORY}/pandoc.exe`,
		[`${DIRECTORY}/COPYING.rtf`, `${DIRECTORY}/COPYRIGHT.txt`],
	),
	"darwin-x64": release(
		"x86_64-macOS.zip",
		"90e0c66d00fb4dd2333c11d26498f57093548a68e58a1d0f5ffe874dd8624ca8",
		30_539_068,
		`${DIRECTORY}-x86_64/bin/pandoc`,
	),
	"darwin-arm64": release(
		"arm64-macOS.zip",
		"71b87dae3a842e217588afcc2a263562eed7e97c262b15793721d7a687f17903",
		46_507_246,
		`${DIRECTORY}-arm64/bin/pandoc`,
	),
	"linux-x64": release(
		"linux-amd64.tar.gz",
		"b1b952cf00581713d9141f571b1855bc40fc766061ea97e51bba6f48efa0ddac",
		38_867_415,
		`${DIRECTORY}/bin/pandoc`,
	),
	"linux-arm64": release(
		"linux-arm64.tar.gz",
		"715e5137b7594c243c4f5462ebae6d62d9d3f5bfa826f4ae833ade5e40a07052",
		41_672_664,
		`${DIRECTORY}/bin/pandoc`,
	),
};

/** Archive officielle pour cet ordinateur, null s'il n'y en a pas. */
export function findPandocRelease(
	platform: string,
	arch: string,
): PandocRelease | null {
	return RELEASES[`${platform}-${arch}`] ?? null;
}
