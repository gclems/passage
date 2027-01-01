import type { ContextMenuParams, WebContents } from "electron";
import { expect, it, vi } from "vitest";

vi.mock("electron", () => ({ app: {}, Menu: {} }));
vi.mock("./locale", () => ({ i18n: { t: (key: string) => key } }));

const { contextMenuTemplate } = await import("./context-menu");

const replaceMisspelling = vi.fn();
const addWordToSpellCheckerDictionary = vi.fn();
const webContents = {
	replaceMisspelling,
	session: { addWordToSpellCheckerDictionary },
} as unknown as WebContents;

const template = (params: Partial<ContextMenuParams>) =>
	contextMenuTemplate(webContents, {
		isEditable: true,
		misspelledWord: "",
		dictionarySuggestions: [],
		editFlags: {
			canCut: false,
			canCopy: false,
			canPaste: true,
			canSelectAll: true,
		} as ContextMenuParams["editFlags"],
		...params,
	});

const labels = (params: Partial<ContextMenuParams>) =>
	template(params)?.map(({ label, type }) => label ?? type);

const edition = [
	"contextMenu.cut",
	"contextMenu.copy",
	"contextMenu.paste",
	"separator",
	"contextMenu.selectAll",
];

it("n'a pas de menu hors d'un champ modifiable", () => {
	expect(template({ isEditable: false })).toBeNull();
});

it("propose l'édition seule sur un mot correct", () => {
	expect(labels({})).toEqual(edition);
	expect(template({})?.map(({ enabled }) => enabled)).toEqual([
		false,
		false,
		true,
		undefined,
		true,
	]);
});

it("propose d'abord les suggestions et le dictionnaire", () => {
	const params = {
		misspelledWord: "mezon",
		dictionarySuggestions: ["maison", "melon"],
	};
	expect(labels(params)).toEqual([
		"maison",
		"melon",
		"separator",
		"contextMenu.addToDictionary",
		"separator",
		...edition,
	]);
	const items = template(params) ?? [];
	for (const index of [1, 3]) (items[index].click as () => void)();
	expect(replaceMisspelling).toHaveBeenCalledWith("melon");
	expect(addWordToSpellCheckerDictionary).toHaveBeenCalledWith("mezon");
});

it("dit qu'il n'y a pas de suggestion", () => {
	expect(labels({ misspelledWord: "xzq" })?.slice(0, 2)).toEqual([
		"contextMenu.noSuggestion",
		"separator",
	]);
});
