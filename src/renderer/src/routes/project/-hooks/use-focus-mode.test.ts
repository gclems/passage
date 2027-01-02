import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
	canLeaveWith,
	toggleFocusMode,
} from "@/routes/project/-hooks/use-focus-mode";
import { useActiveDocumentStore } from "@/stores/active-document";
import { useFocusModeStore } from "@/stores/focus-mode";
import { useLayoutStore } from "@/stores/layout";
import { useSearchStore } from "@/stores/search";

/** Élément réduit aux sélecteurs auxquels lui ou un de ses parents répond. */
class FakeElement {
	constructor(private readonly selector = "") {}
	closest(selectors: string): FakeElement | null {
		return this.selector && selectors.includes(this.selector) ? this : null;
	}
}

const body = new FakeElement();
let popup: string | null;

beforeEach(() => {
	popup = null;
	vi.stubGlobal("Element", FakeElement);
	vi.stubGlobal("document", {
		body,
		querySelector: (selector: string) =>
			popup && selector.includes(popup) ? body : null,
	});
	useActiveDocumentStore.setState({ activeDocument: "books/b1/s.md" });
	useLayoutStore.setState({ projectBarOpened: true, toolBarOpened: false });
});

afterEach(() => {
	useFocusModeStore.getState().setEnabled(false);
	useSearchStore.getState().reset();
	vi.unstubAllGlobals();
});

const isEnabled = () => useFocusModeStore.getState().enabled;
const bars = () => {
	const { projectBarOpened, toolBarOpened } = useLayoutStore.getState();
	return [projectBarOpened, toolBarOpened];
};

describe("entrée et sortie", () => {
	it("laisse les barres comme elles étaient, recherche comprise", () => {
		useSearchStore.getState().open("project");
		toggleFocusMode();
		expect(isEnabled()).toBe(true);
		expect(useSearchStore.getState().opened).toBe(false);

		useSearchStore.getState().open("document");
		useSearchStore.getState().close();
		toggleFocusMode();
		expect(isEnabled()).toBe(false);
		expect(bars()).toEqual([true, false]);
	});

	it("demande un document affiché", () => {
		useActiveDocumentStore.setState({ activeDocument: null });
		toggleFocusMode();
		expect(isEnabled()).toBe(false);
	});

	it.each(["dialog", "menu"])("ne fait rien derrière : %s", (role) => {
		popup = `[role="${role}"]`;
		toggleFocusMode();
		expect(isEnabled()).toBe(false);
	});
});

describe("Échap", () => {
	const press = (
		target: FakeElement,
		options: Partial<KeyboardEvent> = {},
	): boolean =>
		canLeaveWith({
			key: "Escape",
			repeat: false,
			isComposing: false,
			...options,
			target: target as unknown as EventTarget,
		} as KeyboardEvent);
	const editor = new FakeElement(".tiptap");

	it("sort depuis le texte, la page ou la barre du mode", () => {
		expect(press(editor)).toBe(true);
		expect(press(body)).toBe(true);
		expect(press(new FakeElement("[data-focus-mode-bar]"))).toBe(true);
	});

	it("est laissé à ce qui l'utilise déjà", () => {
		expect(press(new FakeElement(".toast"))).toBe(false);
		expect(press(editor, { isComposing: true })).toBe(false);
		expect(press(editor, { repeat: true })).toBe(false);
		expect(press(editor, { key: "a" })).toBe(false);

		popup = '[role="alertdialog"]';
		expect(press(editor)).toBe(false);
		popup = null;
		useSearchStore.getState().open("document");
		expect(press(editor)).toBe(false);
	});
});
