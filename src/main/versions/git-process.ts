import { spawn } from "node:child_process";

import { resolveEmbeddedGitDir, setupEnvironment } from "dugite";

import { VersionFailure } from "./version-error";

export type GitOptions = {
	/** Dossier de travail, jamais celui du projet. */
	cwd: string;
	env: Record<string, string>;
	input?: string;
};

/**
 * Environnement de l'application, sans rien de ce qui règle Git : ni les
 * variables, ni les configurations de la machine.
 */
function cleanEnvironment(): NodeJS.ProcessEnv {
	return Object.fromEntries(
		Object.entries(process.env).filter(([name]) => !/^GIT_/i.test(name)),
	);
}

/** Lance le Git fourni avec Passage, et renvoie ce qu'il écrit. */
export function runGit(
	args: string[],
	{ cwd, env, input = "" }: GitOptions,
): Promise<Buffer> {
	const setup = setupEnvironment(
		{
			...env,
			// Celui de Passage, même si la machine en désigne un autre.
			LOCAL_GIT_DIRECTORY: resolveEmbeddedGitDir(),
			GIT_TERMINAL_PROMPT: "0",
			GIT_PAGER: "cat",
			GIT_CONFIG_NOSYSTEM: "1",
			GIT_ATTR_NOSYSTEM: "1",
			GIT_NO_REPLACE_OBJECTS: "1",
			GIT_NO_LAZY_FETCH: "1",
			// Messages d'erreur reconnus plus bas.
			LC_ALL: "C",
		},
		cleanEnvironment(),
	);
	return new Promise((resolve, reject) => {
		// Sans shell. windowsHide : sinon une console clignote sous Windows.
		const child = spawn(setup.gitLocation, args, {
			cwd,
			env: setup.env,
			windowsHide: true,
		});
		const output: Buffer[] = [];
		const errors: Buffer[] = [];
		child.stdout.on("data", (chunk: Buffer) => output.push(chunk));
		child.stderr.on("data", (chunk: Buffer) => errors.push(chunk));
		child.on("error", (error) =>
			reject(
				new VersionFailure("gitUnavailable", error.message, { cause: error }),
			),
		);
		child.on("close", (exitCode) => {
			if (exitCode === 0) resolve(Buffer.concat(output));
			else {
				reject(
					toFailure(args[0], exitCode, Buffer.concat(errors).toString("utf8")),
				);
			}
		});
		// Git peut s'arrêter avant d'avoir tout lu : son code de sortie suffit.
		child.stdin.on("error", () => undefined);
		child.stdin.end(input);
	});
}

/** Sortie non nulle de Git, hors de ce qu'on sait expliquer. */
export class GitExitError extends VersionFailure {
	constructor(
		command: string,
		readonly exitCode: number | null,
		stderr: string,
	) {
		super("unknown", `git ${command} (${exitCode}) ${stderr.trim()}`);
	}
}

function toFailure(
	command: string,
	exitCode: number | null,
	stderr: string,
): VersionFailure {
	if (/No space left|quota exceeded/i.test(stderr)) {
		return new VersionFailure("diskFull", stderr);
	}
	if (/permission denied|read-only file system/i.test(stderr)) {
		return new VersionFailure("permissionDenied", stderr);
	}
	if (
		/bad object|not a valid object|corrupt|missing (blob|tree)|unable to read|could not parse|bad tree/i.test(
			stderr,
		)
	) {
		return new VersionFailure("damaged", stderr);
	}
	return new GitExitError(command, exitCode, stderr);
}
