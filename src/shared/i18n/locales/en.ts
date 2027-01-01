// Langue de référence : les autres langues doivent avoir exactement les mêmes clés.
export const en = {
	menu: {
		file: "File",
		openProject: "Open Project…",
		closeProject: "Close Project",
		settings: "Settings…",
		language: "Interface Language",
		textLanguage: "Text Language",
		typography: "Automatic French Typography",
	},
	common: {
		cancel: "Cancel",
	},
	contextMenu: {
		noSuggestion: "No suggestions",
		addToDictionary: "Add to Dictionary",
		cut: "Cut",
		copy: "Copy",
		paste: "Paste",
		selectAll: "Select All",
	},
	dialog: {
		projectFiles: "Passage projects",
		textLanguageFailed: {
			message: "Unable to change the text language",
			detail:
				"The project's .passage file is invalid or cannot be written. It has not been changed.",
		},
		unsaved: {
			message: "Save changes before closing?",
			detail: "Your changes will be lost if you don't save them.",
			save: "Save",
			discard: "Don't Save",
		},
	},
	directoryInput: {
		choose: "Choose a folder",
	},
	settings: {
		title: "Settings",
	},
	home: {
		newProject: "Create a new project",
		openProject: "Open a project",
		recentProjects: "Recent projects",
		missingProject: "Project not found",
		removeRecent: "Remove from list",
	},
	newProject: {
		title: "New project",
		fields: {
			title: {
				label: "Title",
				description: "The title is provisional, you can change it later.",
				required: "Please enter a title for your project",
			},
			path: {
				label: "Project location",
				description: "Select where the project folder will be created.",
				required: "Please enter the project location",
				target: "The project will be created in: {{path}}",
			},
		},
		submit: "Create project",
		errors: {
			pathNotFound: "This location does not exist",
			pathUnreadable: "Unable to read this location",
			invalidTitle: "This title cannot be turned into a valid folder name",
			fileExists: "A file named “{{name}}” already exists at this location",
			folderNotEmpty: "The folder “{{name}}” already exists and is not empty",
			createFailed: "Unable to create the project: {{reason}}",
		},
	},
	project: {
		closeProject: "Close project",
		openFailed: "Unable to open the project",
		fsErrors: {
			noProject: "No project is open in this window",
			invalidProjectFile: "This file is not a Passage project",
			newerFormat:
				"This project was created with a newer version of Passage. Update Passage to open it.",
			invalidPath: "This location is not valid",
			invalidContent: "This content is not valid",
			alreadyExists: "An item with the same name already exists",
			notFound: "File or folder not found",
			permissionDenied: "Passage is not allowed to access this location",
			diskFull: "There is not enough disk space",
			unknown: "An unexpected error occurred",
		},
		categories: {
			manuscript: "Manuscript",
			unclassified: "Unsorted ({{total}})",
			trash: "Trash ({{total}})",
		},
		structure: {
			types: {
				part: "Part",
				chapter: "Chapter",
				scene: "Scene",
			},
			newTitles: {
				part: "New part",
				chapter: "New chapter",
				scene: "New scene",
			},
			actions: "Actions for “{{title}}”",
			addChapterInside: "Add a chapter inside",
			addSceneInside: "Add a scene inside",
			addAfter: {
				part: "Add a part after",
				chapter: "Add a chapter after",
				scene: "Add a scene after",
			},
			rename: "Rename",
			titleField: "Document title",
			titleRequired: "The title cannot be empty",
			moveUp: "Move up",
			moveDown: "Move down",
			indent: "Move into the previous item",
			outdent: "Move out of the parent item",
			moveToTrash: "Move to trash",
			missing: "File not found",
			removeMissing: "Remove from list",
			restore: "Restore “{{title}}”",
			classify: "Add “{{title}}” to the manuscript",
			unsupportedName: "This file name is not supported",
			expand: "Expand",
			collapse: "Collapse",
			invalidManuscript:
				"This book's manuscript.yaml file cannot be read. Fix it to get its structure back; the texts are untouched.",
			emptyTrash: {
				action: "Empty trash…",
				title: "Empty the trash?",
				description_one:
					"{{count}} document will be removed from the project, and its file sent to your computer's trash.",
				description_other:
					"{{count}} documents will be removed from the project, and their files sent to your computer's trash.",
				confirm: "Empty trash",
				failed:
					"These documents could not be deleted and are still in the trash: {{titles}}",
				shared:
					"These documents stay in the trash, because a manuscript document has the same file name except for case or accents: {{titles}}",
			},
			errors: {
				failed: "Unable to make this change: {{reason}}",
				invalidManuscript:
					"manuscript.yaml is invalid, or has content that Passage cannot rewrite without loss. It was not changed.",
				invalidHeader: "The document header is invalid",
				outdated: "The book's structure has changed in the meantime",
			},
		},
		notes: {
			newNote: "New note",
			newCategory: "New category",
			noteTitle: "Note title",
			categoryTitle: "Category title",
			delete: "Delete…",
			deleteNote: {
				title: "Delete “{{title}}”?",
				description: "Its file will be sent to your computer's trash.",
				confirm: "Delete note",
			},
			deleteCategory: {
				title: "Delete the “{{title}}” category?",
				description_one:
					"Its folder and the file it contains will be sent to your computer's trash:",
				description_other:
					"Its folder and the {{count}} files it contains will be sent to your computer's trash:",
				confirm: "Delete category",
			},
			errors: {
				invalidConfig:
					"This category's config.yaml file is invalid. It was not changed.",
				changed:
					"The category's content has changed since you confirmed. Nothing was deleted.",
				unsavedText:
					"Unsaved or conflicting text would be lost. Nothing was deleted.",
			},
		},
		unsaved: "Unsaved changes",
		conflict: {
			title: "“{{title}}” was changed outside Passage",
			description:
				"This file changed on disk while you have unsaved changes. Which version do you want to keep?",
			take: "Load the outside changes",
			takeHint: "Your unsaved changes will be replaced.",
			keep: "Keep my version",
			keepHint: "The file will be overwritten with your text.",
			later: "Decide later",
		},
		recovery: {
			title: "Recover unsaved text?",
			description:
				"Passage stopped before it could save these documents to their files:",
			missing: "(file is gone, it will be recreated)",
			restore: "Restore",
			restoreHint:
				"The text is put back in the editor. If a file has changed since, you will choose which version to keep.",
			ignore: "Ignore",
			ignoreHint: "This unsaved text will be permanently deleted.",
			later: "Decide later",
			restoreFailed: "Unable to restore: {{files}}",
			restoreSkipped:
				"Another unsaved text is kept for the next time the project is opened: {{files}}",
		},
		editor: {
			menu: "Menu",
			save: "Save all",
			saveFailed: "Unable to save: {{files}}",
			reset: "Revert to the text from the start of this session",
			bold: "Bold",
			italic: "Italic",
			blockquote: "Quote",
			sceneBreak: "Scene break",
			noDocument: "No document selected",
			placeholder: "Once upon a time…",
		},
		counter: {
			document: "Current document",
			element: "“{{title}}” and its contents",
			book: "Book “{{title}}”",
			selection: "Selection",
			words: "Words",
			characters: "Characters, with spaces",
			charactersWithoutSpaces: "Characters, no spaces",
		},
	},
	// Contenu écrit dans les nouveaux projets (resources/project-template).
	template: {
		chapter1: "Chapter 1",
		scene1: "Scene 1",
		notes: {
			characters: "Characters",
			places: "Places",
			keyItems: "Key items",
			others: "Others",
			maincharacter: "Main character",
		},
	},
};

type Widen<T> = { [K in keyof T]: T[K] extends string ? string : Widen<T[K]> };

export type Translation = Widen<typeof en>;
