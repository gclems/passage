// Langue de référence : les autres langues doivent avoir exactement les mêmes clés.
export const en = {
	menu: {
		file: "File",
		openProject: "Open Project…",
		closeProject: "Close Project",
		settings: "Settings…",
		language: "Language",
	},
	common: {
		cancel: "Cancel",
	},
	dialog: {
		projectFiles: "Passage projects",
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
			metadata: "Metadata",
			save: "Save all",
			saveFailed: "Unable to save: {{files}}",
			reset: "Revert to the text from the start of this session",
			alignLeft: "Align left",
			alignCenter: "Align center",
			alignRight: "Align right",
			bold: "Bold",
			italic: "Italic",
			underline: "Underline",
			link: "Link",
			unlink: "Unlink",
			noDocument: "No document selected",
			placeholder: "Once upon a time…",
		},
		toolBar: "Toolbar",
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
