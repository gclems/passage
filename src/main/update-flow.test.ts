import { afterEach, beforeEach, expect, it, vi } from "vitest";

import { CHECK_TIMEOUT_MS, createUpdateFlow } from "./update-flow";

const check = vi.fn<() => Promise<string | null>>();
const download = vi.fn<() => Promise<void>>();
const install = vi.fn();
const quit = vi.fn();
const onNotice = vi.fn();
const onProgress = vi.fn();

const create = (canInstall = true) =>
	createUpdateFlow({
		source: { check, download, install },
		canInstall,
		quit,
		onNotice,
		onProgress,
	});

/** Flux dont la version 2.0.0 est téléchargée. */
async function createReady() {
	const flow = create();
	const result = await flow.check();
	if (result.status === "downloading") await result.finished;
	return flow;
}

beforeEach(() => {
	vi.resetAllMocks();
	check.mockResolvedValue("2.0.0");
	download.mockResolvedValue();
	vi.spyOn(console, "error").mockImplementation(() => undefined);
});
afterEach(() => {
	vi.useRealTimers();
});

it("ne télécharge rien quand l'app est à jour", async () => {
	check.mockResolvedValue(null);
	const flow = create();
	expect(await flow.check()).toEqual({ status: "upToDate" });
	flow.restart();
	flow.installOnQuit();
	expect(download).not.toHaveBeenCalled();
	expect(onNotice).not.toHaveBeenCalled();
	expect(quit).not.toHaveBeenCalled();
	expect(install).not.toHaveBeenCalled();
});

it("télécharge, puis signale la version prête, y compris aux fenêtres suivantes", async () => {
	const flow = create();
	const result = await flow.check();
	expect(result).toMatchObject({ status: "downloading", version: "2.0.0" });
	expect(result.status === "downloading" && (await result.finished)).toBe(true);
	const notice = { version: "2.0.0", action: "restart" };
	expect(onNotice).toHaveBeenCalledExactlyOnceWith(notice);
	expect(flow.getNotice()).toEqual(notice);
});

it("ne cherche ni ne télécharge deux fois en même temps", async () => {
	let finish = (): void => undefined;
	download.mockReturnValue(
		new Promise((resolve) => {
			finish = resolve;
		}),
	);
	const flow = create();
	const [first, second] = await Promise.all([flow.check(), flow.check()]);
	expect(second).toBe(first);
	expect(await flow.check()).toBe(first);
	finish();
	if (first.status === "downloading") await first.finished;
	// Une nouvelle recherche effacerait la version prête.
	expect(await flow.check()).toEqual({ status: "ready", version: "2.0.0" });
	expect(check).toHaveBeenCalledOnce();
	expect(download).toHaveBeenCalledOnce();
});

it("échoue sans avis, et peut réessayer", async () => {
	const flow = create();
	check.mockRejectedValueOnce(new Error("hors ligne"));
	expect(await flow.check()).toEqual({ status: "failed" });
	download.mockRejectedValueOnce(new Error("coupure"));
	const result = await flow.check();
	expect(result.status === "downloading" && (await result.finished)).toBe(
		false,
	);
	flow.installOnQuit();
	expect(install).not.toHaveBeenCalled();
	expect(onNotice).not.toHaveBeenCalled();
	expect(await flow.check()).toMatchObject({ status: "downloading" });
});

it("abandonne une recherche restée sans réponse", async () => {
	vi.useFakeTimers();
	check.mockReturnValue(new Promise(() => undefined));
	const result = create().check();
	await vi.advanceTimersByTimeAsync(CHECK_TIMEOUT_MS);
	expect(await result).toEqual({ status: "failed" });
});

it("signale seulement la version que l'app ne sait pas installer", async () => {
	const flow = create(false);
	expect(await flow.check()).toEqual({ status: "available", version: "2.0.0" });
	await flow.check();
	expect(onNotice).toHaveBeenCalledExactlyOnceWith({
		version: "2.0.0",
		action: "download",
	});
	flow.restart();
	flow.installOnQuit();
	expect(download).not.toHaveBeenCalled();
	expect(quit).not.toHaveBeenCalled();
	expect(install).not.toHaveBeenCalled();
});

it("montre la recherche, puis le téléchargement, jusqu'à la version prête", async () => {
	const steps: unknown[] = [];
	onProgress.mockImplementation((progress) => steps.push(progress));
	onNotice.mockImplementation(() => steps.push("avis"));
	let finish = (): void => undefined;
	download.mockReturnValue(
		new Promise((resolve) => {
			finish = resolve;
		}),
	);
	const flow = create();
	expect(flow.getProgress()).toBeNull();
	const checking = flow.check();
	expect(flow.getProgress()).toEqual({ status: "checking" });
	const result = await checking;
	const downloading = { status: "downloading", version: "2.0.0" };
	expect(flow.getProgress()).toEqual(downloading);
	finish();
	if (result.status === "downloading") await result.finished;
	expect(flow.getProgress()).toBeNull();
	expect(steps).toEqual([{ status: "checking" }, downloading, "avis", null]);
	// Version déjà prête : rien ne se passe, rien n'est montré.
	await flow.check();
	expect(steps).toHaveLength(4);
});

it("ne montre plus rien après une recherche sans téléchargement", async () => {
	const checkAndGetSteps = async (canInstall: boolean) => {
		onProgress.mockClear();
		const flow = create(canInstall);
		await flow.check();
		expect(flow.getProgress()).toBeNull();
		return onProgress.mock.calls.map(([progress]) => progress);
	};
	const steps = [{ status: "checking" }, null];
	expect(await checkAndGetSteps(false)).toEqual(steps);
	check.mockResolvedValueOnce(null);
	expect(await checkAndGetSteps(true)).toEqual(steps);
	check.mockRejectedValueOnce(new Error("hors ligne"));
	expect(await checkAndGetSteps(true)).toEqual(steps);
});

it("ne montre plus rien après un téléchargement échoué ou une recherche abandonnée", async () => {
	const flow = create();
	download.mockRejectedValueOnce(new Error("coupure"));
	const result = await flow.check();
	if (result.status === "downloading") await result.finished;
	expect(flow.getProgress()).toBeNull();
	expect(onProgress).toHaveBeenLastCalledWith(null);

	vi.useFakeTimers();
	check.mockReturnValue(new Promise(() => undefined));
	const abandoned = flow.check();
	await vi.advanceTimersByTimeAsync(CHECK_TIMEOUT_MS - 1);
	expect(flow.getProgress()).toEqual({ status: "checking" });
	await vi.advanceTimersByTimeAsync(1);
	await abandoned;
	expect(flow.getProgress()).toBeNull();
	expect(onProgress).toHaveBeenLastCalledWith(null);
});

it("« Plus tard » retire l'avis jusqu'à la version suivante", async () => {
	const flow = create(false);
	await flow.check();
	flow.postpone();
	flow.postpone();
	expect(flow.getNotice()).toBeNull();
	await flow.check();
	expect(onNotice.mock.calls.map(([notice]) => notice?.version)).toEqual([
		"2.0.0",
		undefined,
	]);
	check.mockResolvedValue("2.1.0");
	await flow.check();
	expect(flow.getNotice()?.version).toBe("2.1.0");
});

it("installe à la fermeture sans relancer, même après « Plus tard »", async () => {
	const flow = await createReady();
	flow.postpone();
	expect(install).not.toHaveBeenCalled();
	flow.installOnQuit();
	flow.installOnQuit();
	expect(install).toHaveBeenCalledExactlyOnceWith(false);
});

it("« Redémarrer » demande la fermeture, et n'installe qu'à la fin", async () => {
	const flow = await createReady();
	flow.restart();
	expect(quit).toHaveBeenCalledOnce();
	expect(install).not.toHaveBeenCalled();
	flow.installOnQuit();
	expect(install).toHaveBeenCalledExactlyOnceWith(true);
});

it("oublie le redémarrage si la fermeture est annulée", async () => {
	const flow = await createReady();
	flow.restart();
	flow.quitCancelled();
	flow.installOnQuit();
	expect(install).toHaveBeenCalledExactlyOnceWith(false);
});
