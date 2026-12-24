import type { Translation } from "./en";

export const fr = {
	menu: {
		file: "Fichier",
		openProject: "Ouvrir un projet…",
		closeProject: "Fermer le projet",
		settings: "Paramètres…",
		language: "Langue",
	},
	common: {
		cancel: "Annuler",
	},
	dialog: {
		projectFiles: "Projets Passage",
		unsaved: {
			message: "Enregistrer les modifications avant de fermer ?",
			detail: "Si vous ne les enregistrez pas, elles seront perdues.",
			save: "Enregistrer",
			discard: "Ne pas enregistrer",
		},
	},
	directoryInput: {
		choose: "Choisir un dossier",
	},
	settings: {
		title: "Paramètres",
	},
	home: {
		newProject: "Créer un nouveau projet",
		openProject: "Ouvrir un projet",
		recentProjects: "Projets récents",
		missingProject: "Projet introuvable",
		removeRecent: "Retirer de la liste",
	},
	newProject: {
		title: "Nouveau projet",
		fields: {
			title: {
				label: "Titre",
				description:
					"Le titre est provisoire, il pourra être modifié plus tard.",
				required: "Veuillez saisir un titre pour votre projet",
			},
			path: {
				label: "Chemin du projet",
				description:
					"Sélectionner l'endroit où le répertoire du projet sera créé.",
				required: "Veuillez saisir l'emplacement du projet",
				target: "Le projet sera créé dans : {{path}}",
			},
		},
		submit: "Créer le projet",
		errors: {
			pathNotFound: "Cet emplacement n'existe pas",
			pathUnreadable: "Impossible de lire cet emplacement",
			invalidTitle: "Ce titre ne permet pas de former un nom de dossier valide",
			fileExists: "Un fichier « {{name}} » existe déjà à cet emplacement",
			folderNotEmpty: "Le dossier « {{name}} » existe déjà et n'est pas vide",
			createFailed: "Impossible de créer le projet : {{reason}}",
		},
	},
	project: {
		closeProject: "Fermer le projet",
		categories: {
			manuscript: "Manuscrit",
		},
		unsaved: "Modifications non enregistrées",
		editor: {
			metadata: "Métadonnées",
			save: "Tout enregistrer",
			saveFailed: "Impossible d'enregistrer : {{files}}",
			reset: "Réinitialiser",
			alignLeft: "Aligner à gauche",
			alignCenter: "Centrer",
			alignRight: "Aligner à droite",
			bold: "Gras",
			italic: "Italique",
			underline: "Souligné",
			link: "Lien",
			unlink: "Supprimer le lien",
			noDocument: "Aucun document sélectionné",
			placeholder: "Il était une fois…",
		},
		toolBar: "Barre d'outils",
	},
	template: {
		chapter1: "Chapitre 1",
		scene1: "Scène 1",
		notes: {
			characters: "Personnages",
			places: "Lieux",
			keyItems: "Objets clé",
			others: "Autres",
			maincharacter: "Personnage principal",
		},
	},
} satisfies Translation;
