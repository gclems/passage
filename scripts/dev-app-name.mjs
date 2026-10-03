// En dev sur macOS, le titre du premier menu vient du Info.plist du binaire
// Electron (node_modules), pas du code : on y inscrit le productName.
import { execFileSync } from "node:child_process";
import { readFileSync, utimesSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";

if (process.platform !== "darwin") process.exit(0);

const require = createRequire(import.meta.url);
const { productName } = JSON.parse(readFileSync("package.json", "utf8"));
const app = join(dirname(require.resolve("electron")), "dist", "Electron.app");
const plist = join(app, "Contents", "Info.plist");

for (const key of ["CFBundleName", "CFBundleDisplayName"]) {
	execFileSync("/usr/libexec/PlistBuddy", [
		"-c",
		`Set :${key} ${productName}`,
		plist,
	]);
}

// Force macOS (LaunchServices) à relire le bundle.
const now = new Date();
utimesSync(app, now, now);

console.log(`Electron (dev) renommé en "${productName}"`);
