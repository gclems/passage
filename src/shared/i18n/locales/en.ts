// Langue de référence : les autres langues doivent avoir exactement les mêmes clés.
export const en = {
	menu: {
		file: "File",
		openProject: "Open Project…",
		export: "Export…",
		closeProject: "Close Project",
		settings: "Settings…",
		language: "Interface Language",
		textLanguage: "Text Language",
		typography: "Automatic French Typography",
		help: "Help",
		checkForUpdates: "Check for Updates…",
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
	update: {
		ready: "Passage {{version}} is ready",
		readyDetail:
			"Restart to install it. Otherwise it will be installed when you quit Passage.",
		restart: "Restart",
		later: "Later",
		available: "Passage {{version}} is available",
		availableDetail:
			"This copy of Passage cannot update itself. You can download the new version from its page.",
		openPage: "Open Download Page",
		upToDate: "Passage is up to date",
		currentVersion: "You are using version {{version}}.",
		downloading: "Passage {{version}} is downloading",
		downloadingDetail:
			"You can keep writing. Passage will tell you when it is ready.",
		failed: "Unable to get updates",
		failedDetail: "Check your internet connection, then try again later.",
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
				text: "Free text",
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
		export: {
			action: "Export…",
			title: "Export “{{title}}”",
			titleNoBook: "Export",
			noBook: "This project has no book to export.",
			format: "Format",
			formats: {
				docx: "Word (.docx)",
				epub: "E-book (.epub)",
			},
			formatHints: {
				docx: "To proofread, edit or send to a publisher.",
				epub: "To read on an e-reader, a tablet or a phone.",
			},
			scope:
				"All the texts in this book's manuscript, in order. Neither the trash nor unclassified documents.",
			submit: "Export…",
			retry: "Try again",
			close: "Close",
			stop: "Stop",
			missing: {
				description:
					"The files of these documents are missing or unreadable. They will not be in the export:",
				confirm: "Export without them",
			},
			pandoc: {
				description:
					"To export, Passage uses Pandoc, a free and open source program that is not on this computer yet.",
				source:
					"Passage will download its official version {{version}} ({{size}} MB) from Pandoc's page on github.com. Your texts are not sent. This is only needed once.",
				confirm: "Download and export",
			},
			progress: {
				download: "Downloading Pandoc: {{received}} of {{total}} MB",
				install: "Verified, installing Pandoc…",
				convert: "Creating the file…",
				waiting: "Preparing the export…",
			},
			done: "“{{name}}” has been created.",
			showInFolder: "Show in folder",
			conflict:
				"Nothing was exported: first choose which version to keep of the texts changed outside Passage.",
			saveFailed: "Nothing was exported: these texts could not be saved.",
			errors: {
				invalidProject:
					"This book's manuscript.yaml file, or the project's .passage file, cannot be read.",
				emptyBook: "This book has no document to export.",
				unsupportedPlatform:
					"Pandoc does not exist for this type of computer: exporting is not possible here.",
				network:
					"Pandoc could not be downloaded. Check your internet connection, or your proxy, then try again.",
				checksum:
					"The downloaded file is not the expected official version of Pandoc. It was deleted without being used.",
				diskFull: "There is not enough disk space.",
				permissionDenied:
					"Passage does not have permission to write to this location.",
				pandocDamaged:
					"Pandoc was damaged and has been deleted. Try again: Passage will offer to download it again.",
				pandocUnusable:
					"Pandoc could not run. An antivirus may be blocking it, or the computer may be out of memory. Wait a moment or close other programs, then try again.",
				conversionFailed: "Pandoc could not create the file.",
				timeout: "Creating the file took too long.",
				fileInUse:
					"The file to replace was not changed: it is open in another program, such as Word, or protected. Close it and try again, or choose another name.",
				unknown: "An unexpected error occurred.",
			},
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
		search: {
			action: "Search ({{shortcut}})",
			title: "Search",
			field: "Text to find",
			previous: "Previous result (Shift+F3)",
			next: "Next result (F3)",
			close: "Close search (Esc)",
			scope: "Where to search",
			scopes: {
				project: "Whole project",
				document: "Current document",
			},
			includeTrash: "Include the trash",
			wholeWord: "Whole word",
			exact: "Match case and accents",
			sections: {
				unclassified: "Unsorted",
				trash: "Trash",
				notes: "Notes",
			},
			pending: "Searching…",
			noDocument: "No document open",
			noResult: "No results",
			results_one: "{{count, number}} result",
			results_other: "{{count, number}} results",
			documents_one: "{{count, number}} document",
			documents_other: "{{count, number}} documents",
			summary: "{{results}} in {{documents}}",
			limited: "Only {{count, number}} are shown. F3 goes through all of them.",
			more_one: "and {{count, number}} more result",
			more_other: "and {{count, number}} more results",
			inTitle: "Title:",
			unreadable:
				"These items could not be searched, their file is missing or unreadable:",
		},
		metadata: {
			title: "Details of “{{title}}”",
			type: "Type",
			noType: "Not set, treated as a chapter",
			unknownType: "{{type}} (unknown, treated as a chapter)",
			status: "Status",
			statuses: {
				draft: "Draft",
				revised: "Revised",
				final: "Final",
			},
			none: "None",
			pov: "Point of view",
			noteWithoutId: "{{title}} (missing, invalid or duplicate identifier)",
			povNotFound:
				"No note has this identifier. The value is kept as is in the file.",
			summary: "Summary",
			labels: "Labels",
			addLabel: "Add a label",
			labelHint: "Enter to add",
			removeLabel: "Remove label “{{label}}”",
			invalidHeader:
				"This document's header is invalid. Fix its file in a text editor to change its details.",
			unreadable:
				"Passage cannot edit this field in its current form. It is kept as is in the file.",
			changed:
				"This field was changed outside Passage. Its new value is displayed",
			labelFailed: "Could not add the label being typed",
			summaryProblems: {
				conflict:
					"The summary of “{{title}}” was also changed outside Passage. Choose which version to keep in the document's details.",
				failed:
					"Could not save the summary of “{{title}}”. Your text is kept in the document's details.",
			},
			conflict: {
				description: "The summary was also changed outside Passage:",
				empty: "(empty)",
				take: "Use this one",
				keep: "Keep mine",
			},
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
