// Git fourni avec l'app (dugite), à l'empaquetage : celui du processeur visé, et
// un essai du résultat. Les fichiers gardés sont listés dans electron-builder.yml.
const { execFileSync } = require("node:child_process");
const { existsSync } = require("node:fs");
const { dirname, join } = require("node:path");

const { Arch } = require("electron-builder");

/**
 * pnpm install ne télécharge que le Git de la machine qui construit : sur un Mac
 * à puce Apple, l'app pour Intel recevrait le mauvais. L'archive est gardée dans
 * le dossier temporaire, et son empreinte vérifiée, par dugite.
 */
exports.beforePack = ({ electronPlatformName, arch }) => {
	if (electronPlatformName !== process.platform) {
		throw new Error(
			`Passage pour ${electronPlatformName} ne se construit pas sur ${process.platform} : Git serait celui d'un autre système.`,
		);
	}
	const dugite = dirname(require.resolve("dugite/package.json"));
	execFileSync(process.execPath, [join(dugite, "script", "download-git.js")], {
		stdio: "inherit",
		env: { ...process.env, npm_config_arch: Arch[arch] },
	});
};

exports.afterPack = ({ appOutDir, electronPlatformName, arch, packager }) => {
	const resources =
		electronPlatformName === "darwin"
			? join(
					appOutDir,
					`${packager.appInfo.productFilename}.app`,
					"Contents",
					"Resources",
				)
			: join(appOutDir, "resources");
	const git = join(
		resources,
		"app.asar.unpacked/node_modules/dugite/git",
		electronPlatformName === "win32" ? "cmd/git.exe" : "bin/git",
	);
	if (!existsSync(git)) throw new Error(`Git manque dans l'app : ${git}`);
	if (Arch[arch] !== process.arch) return;
	// hash-object : une vraie commande, pas seulement le lanceur de Windows.
	const id = execFileSync(git, ["hash-object", "--stdin"], {
		input: "",
		encoding: "utf8",
		env: { ...process.env, PATH: "" },
	}).trim();
	if (id !== "e69de29bb2d1d6434b8b29ae775ad8c2e48c5391") {
		throw new Error(`Le Git empaqueté ne fonctionne pas : ${id}`);
	}
};
