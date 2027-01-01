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
		openFailed: "Impossible d'ouvrir le projet",
		fsErrors: {
			noProject: "Aucun projet n'est ouvert dans cette fenêtre",
			invalidProjectFile: "Ce fichier n'est pas un projet Passage",
			newerFormat:
				"Ce projet a été créé avec une version plus récente de Passage. Mettez Passage à jour pour l'ouvrir.",
			invalidPath: "Cet emplacement n'est pas valide",
			invalidContent: "Ce contenu n'est pas valide",
			alreadyExists: "Un élément du même nom existe déjà",
			notFound: "Fichier ou dossier introuvable",
			permissionDenied:
				"Passage n'a pas l'autorisation d'accéder à cet emplacement",
			diskFull: "L'espace disque est insuffisant",
			unknown: "Une erreur inattendue s'est produite",
		},
		categories: {
			manuscript: "Manuscrit",
		},
		unsaved: "Modifications non enregistrées",
		conflict: {
			title: "« {{title}} » a été modifié hors de Passage",
			description:
				"Ce fichier a changé sur le disque alors que vous avez des modifications non enregistrées. Quelle version voulez-vous garder ?",
			take: "Reprendre les changements externes",
			takeHint: "Vos modifications non enregistrées seront remplacées.",
			keep: "Garder ma version",
			keepHint: "Le fichier sera écrasé par votre texte.",
			later: "Décider plus tard",
		},
		recovery: {
			title: "Reprendre le texte non enregistré ?",
			description:
				"Passage s'est arrêté avant d'avoir pu enregistrer ces documents dans leur fichier :",
			missing: "(fichier disparu, il sera recréé)",
			restore: "Restaurer",
			restoreHint:
				"Le texte est remis dans l'éditeur. Si un fichier a changé entre-temps, vous choisirez la version à garder.",
			ignore: "Ignorer",
			ignoreHint: "Ces textes non enregistrés seront définitivement supprimés.",
			later: "Décider plus tard",
			restoreFailed: "Impossible de restaurer : {{files}}",
			restoreSkipped:
				"Un autre texte non enregistré est gardé pour la prochaine ouverture du projet : {{files}}",
		},
		editor: {
			metadata: "Métadonnées",
			save: "Tout enregistrer",
			saveFailed: "Impossible d'enregistrer : {{files}}",
			reset: "Revenir au texte du début de session",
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
