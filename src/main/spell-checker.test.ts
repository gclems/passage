import { afterEach, beforeEach, expect, it, vi } from "vitest";

const state = vi.hoisted(() => ({
	focused: null as { language: string | null } | null,
	locale: "fr",
	onWindow: (): void => undefined,
	onLocale: (): void => undefined,
	set: vi.fn(),
}));
vi.mock("electron", () => ({
	BrowserWindow: { getFocusedWindow: () => state.focused },
	session: {
		defaultSession: {
			availableSpellCheckerLanguages: ["en-US", "fr", "de"],
			setSpellCheckerLanguages: state.set,
			on: () => undefined,
		},
	},
}));
vi.mock("./locale", () => ({
	getLocale: () => state.locale,
	onLocaleChange: (listener: () => void) => {
		state.onLocale = listener;
	},
}));
vi.mock("./window-state", () => ({
	getTextLanguage: (window: { language: string | null }) => window.language,
	onWindowStateChange: (listener: () => void) => {
		state.onWindow = listener;
	},
}));

const { platform } = process;
const setPlatform = (value: string) =>
	Object.defineProperty(process, "platform", { value });

beforeEach(() => {
	vi.resetModules();
	state.set.mockClear();
	state.focused = null;
	state.locale = "fr";
});
afterEach(() => setPlatform(platform));

it("suit la langue de la fenêtre active", async () => {
	setPlatform("win32");
	const { setupSpellChecker } = await import("./spell-checker");
	setupSpellChecker();
	const focus = (language: string | null) => {
		state.focused = { language };
		state.onWindow();
	};
	focus("de");
	focus("de");
	// Application en arrière-plan : rien ne change.
	state.focused = null;
	state.onWindow();
	focus("ja");
	focus(null);
	state.locale = "en";
	state.onLocale();
	expect(state.set.mock.calls).toEqual([
		[["fr"]],
		[["de"]],
		[[]],
		[["fr"]],
		[["en-US"]],
	]);
});

it("laisse macOS choisir la langue", async () => {
	setPlatform("darwin");
	const { setupSpellChecker } = await import("./spell-checker");
	setupSpellChecker();
	expect(state.set).not.toHaveBeenCalled();
});
