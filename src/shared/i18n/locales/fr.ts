import type { Translation } from "./en";

export const fr = {
	menu: {
		file: "Fichier",
		openProject: "Ouvrir un projet…",
		export: "Exporter…",
		closeProject: "Fermer le projet",
		settings: "Paramètres…",
		language: "Langue de l'interface",
		textLanguage: "Langue du texte",
		typography: "Typographie française automatique",
		help: "Aide",
		checkForUpdates: "Rechercher les mises à jour…",
	},
	common: {
		cancel: "Annuler",
	},
	contextMenu: {
		noSuggestion: "Aucune suggestion",
		addToDictionary: "Ajouter au dictionnaire",
		cut: "Couper",
		copy: "Copier",
		paste: "Coller",
		selectAll: "Tout sélectionner",
	},
	dialog: {
		projectFiles: "Projets Passage",
		textLanguageFailed: {
			message: "Impossible de changer la langue du texte",
			detail:
				"Le fichier .passage du projet est invalide ou ne peut pas être écrit. Il n'a pas été modifié.",
		},
		unsaved: {
			message: "Enregistrer les modifications avant de fermer ?",
			detail: "Si vous ne les enregistrez pas, elles seront perdues.",
			save: "Enregistrer",
			discard: "Ne pas enregistrer",
		},
	},
	update: {
		ready: "Passage {{version}} est prêt",
		readyDetail:
			"Redémarrez pour l'installer. Sinon, il sera installé quand vous quitterez Passage.",
		restart: "Redémarrer",
		later: "Plus tard",
		available: "Passage {{version}} est disponible",
		availableDetail:
			"Cette installation de Passage ne peut pas se mettre à jour seule. Vous pouvez télécharger la nouvelle version depuis sa page.",
		openPage: "Ouvrir la page",
		upToDate: "Passage est à jour",
		currentVersion: "Vous utilisez la version {{version}}.",
		downloading: "Passage {{version}} est en cours de téléchargement",
		downloadingDetail:
			"Vous pouvez continuer à écrire. Passage vous préviendra quand il sera prêt.",
		failed: "Impossible d'obtenir les mises à jour",
		failedDetail:
			"Vérifiez votre connexion à Internet, puis réessayez plus tard.",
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
			unclassified: "Non classés ({{total}})",
			trash: "Corbeille ({{total}})",
		},
		structure: {
			types: {
				part: "Partie",
				chapter: "Chapitre",
				scene: "Scène",
				text: "Texte libre",
			},
			newTitles: {
				part: "Nouvelle partie",
				chapter: "Nouveau chapitre",
				scene: "Nouvelle scène",
			},
			actions: "Actions sur « {{title}} »",
			addChapterInside: "Ajouter un chapitre dedans",
			addSceneInside: "Ajouter une scène dedans",
			addAfter: {
				part: "Ajouter une partie après",
				chapter: "Ajouter un chapitre après",
				scene: "Ajouter une scène après",
			},
			rename: "Renommer",
			titleField: "Titre du document",
			titleRequired: "Le titre ne peut pas être vide",
			moveUp: "Monter",
			moveDown: "Descendre",
			indent: "Mettre dans l'élément précédent",
			outdent: "Sortir de l'élément parent",
			moveToTrash: "Mettre à la corbeille",
			missing: "Fichier introuvable",
			removeMissing: "Retirer de la liste",
			restore: "Restaurer « {{title}} »",
			classify: "Ajouter « {{title}} » au manuscrit",
			unsupportedName: "Ce nom de fichier n'est pas pris en charge",
			expand: "Déplier",
			collapse: "Replier",
			invalidManuscript:
				"Le fichier manuscript.yaml de ce tome est illisible. Corrigez-le pour retrouver sa structure ; les textes ne sont pas touchés.",
			emptyTrash: {
				action: "Vider la corbeille…",
				title: "Vider la corbeille ?",
				description_one:
					"{{count}} document sera retiré du projet, et son fichier envoyé à la corbeille de votre ordinateur.",
				description_other:
					"{{count}} documents seront retirés du projet, et leurs fichiers envoyés à la corbeille de votre ordinateur.",
				confirm: "Vider la corbeille",
				failed:
					"Ces documents n'ont pas pu être supprimés et restent dans la corbeille : {{titles}}",
				shared:
					"Ces documents restent dans la corbeille, car un document du manuscrit a le même nom de fichier, à la casse ou aux accents près : {{titles}}",
			},
			errors: {
				failed: "Modification impossible : {{reason}}",
				invalidManuscript:
					"manuscript.yaml est invalide, ou contient des éléments que Passage ne peut pas réécrire sans perte. Il n'a pas été modifié.",
				invalidHeader: "L'en-tête du document est invalide",
				outdated: "La structure du tome a changé entre-temps",
			},
		},
		notes: {
			newNote: "Nouvelle note",
			newCategory: "Nouvelle catégorie",
			noteTitle: "Titre de la note",
			categoryTitle: "Titre de la catégorie",
			delete: "Supprimer…",
			deleteNote: {
				title: "Supprimer « {{title}} » ?",
				description:
					"Son fichier sera envoyé à la corbeille de votre ordinateur.",
				confirm: "Supprimer la note",
			},
			deleteCategory: {
				title: "Supprimer la catégorie « {{title}} » ?",
				description_one:
					"Son dossier et le fichier qu'il contient seront envoyés à la corbeille de votre ordinateur :",
				description_other:
					"Son dossier et les {{count}} fichiers qu'il contient seront envoyés à la corbeille de votre ordinateur :",
				confirm: "Supprimer la catégorie",
			},
			errors: {
				invalidConfig:
					"Le fichier config.yaml de cette catégorie est invalide. Il n'a pas été modifié.",
				changed:
					"Le contenu de la catégorie a changé depuis la confirmation. Rien n'a été supprimé.",
				unsavedText:
					"Un texte non enregistré ou en conflit serait perdu. Rien n'a été supprimé.",
			},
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
		export: {
			action: "Exporter…",
			title: "Exporter « {{title}} »",
			titleNoBook: "Exporter",
			noBook: "Ce projet n'a aucun tome à exporter.",
			format: "Format",
			formats: {
				docx: "Word (.docx)",
				epub: "Livre numérique (.epub)",
			},
			formatHints: {
				docx: "Pour relire, corriger ou envoyer à un éditeur.",
				epub: "Pour lire sur une liseuse, une tablette ou un téléphone.",
			},
			scope:
				"Tous les textes du manuscrit de ce tome, dans l'ordre. Ni la corbeille, ni les documents non classés.",
			submit: "Exporter…",
			retry: "Réessayer",
			close: "Fermer",
			stop: "Arrêter",
			missing: {
				description:
					"Le fichier de ces documents est introuvable ou illisible. Ils ne seront pas dans l'export :",
				confirm: "Exporter sans eux",
			},
			pandoc: {
				description:
					"Pour exporter, Passage utilise Pandoc, un logiciel libre et gratuit qui n'est pas encore sur cet ordinateur.",
				source:
					"Passage va télécharger sa version officielle {{version}} ({{size}} Mo) depuis la page de Pandoc sur github.com. Vos textes ne sont pas envoyés. Ce n'est à faire qu'une fois.",
				confirm: "Télécharger et exporter",
			},
			progress: {
				download: "Téléchargement de Pandoc : {{received}} sur {{total}} Mo",
				install: "Vérification réussie, installation de Pandoc…",
				convert: "Création du fichier…",
				waiting: "Préparation de l'export…",
			},
			done: "« {{name}} » a été créé.",
			showInFolder: "Afficher dans le dossier",
			conflict:
				"Rien n'a été exporté : choisissez d'abord quelle version garder des textes modifiés hors de Passage.",
			saveFailed:
				"Rien n'a été exporté : ces textes n'ont pas pu être enregistrés.",
			errors: {
				invalidProject:
					"Le fichier manuscript.yaml de ce tome, ou le fichier .passage du projet, est illisible.",
				emptyBook: "Ce tome n'a aucun document à exporter.",
				unsupportedPlatform:
					"Pandoc n'existe pas pour ce type d'ordinateur : l'export n'y est pas possible.",
				network:
					"Le téléchargement de Pandoc a échoué. Vérifiez votre connexion à Internet, ou votre proxy, puis réessayez.",
				checksum:
					"Le fichier téléchargé n'est pas la version officielle attendue de Pandoc. Il a été supprimé sans être utilisé.",
				diskFull: "L'espace disque est insuffisant.",
				permissionDenied:
					"Passage n'a pas l'autorisation d'écrire à cet emplacement.",
				pandocDamaged:
					"Pandoc était abîmé et a été supprimé. Réessayez : Passage proposera de le télécharger à nouveau.",
				pandocUnusable:
					"Pandoc n'a pas pu fonctionner. Un antivirus le bloque peut-être, ou la mémoire de l'ordinateur est insuffisante. Patientez un instant ou fermez d'autres logiciels, puis réessayez.",
				conversionFailed: "Pandoc n'a pas pu créer le fichier.",
				timeout: "La création du fichier a pris trop de temps.",
				fileInUse:
					"Le fichier à remplacer n'a pas été modifié : il est ouvert dans un autre logiciel, comme Word, ou protégé. Fermez-le puis réessayez, ou choisissez un autre nom.",
				unknown: "Une erreur inattendue s'est produite.",
			},
		},
		editor: {
			menu: "Menu",
			save: "Tout enregistrer",
			saveFailed: "Impossible d'enregistrer : {{files}}",
			reset: "Revenir au texte du début de session",
			bold: "Gras",
			italic: "Italique",
			blockquote: "Citation",
			sceneBreak: "Séparateur de scène",
			noDocument: "Aucun document sélectionné",
			placeholder: "Il était une fois…",
		},
		search: {
			action: "Rechercher ({{shortcut}})",
			title: "Rechercher",
			field: "Texte à chercher",
			previous: "Résultat précédent (Maj+F3)",
			next: "Résultat suivant (F3)",
			close: "Fermer la recherche (Échap)",
			scope: "Où chercher",
			scopes: {
				project: "Tout le projet",
				document: "Document affiché",
			},
			includeTrash: "Inclure la corbeille",
			wholeWord: "Mot entier",
			exact: "Respecter la casse et les accents",
			sections: {
				unclassified: "Non classés",
				trash: "Corbeille",
				notes: "Notes",
			},
			pending: "Recherche…",
			noDocument: "Aucun document affiché",
			noResult: "Aucun résultat",
			results_one: "{{count, number}} résultat",
			results_other: "{{count, number}} résultats",
			documents_one: "{{count, number}} document",
			documents_other: "{{count, number}} documents",
			summary: "{{results}} dans {{documents}}",
			limited: "Seuls {{count, number}} sont affichés. F3 les parcourt tous.",
			more_one: "et {{count, number}} autre résultat",
			more_other: "et {{count, number}} autres résultats",
			inTitle: "Titre :",
			unreadable:
				"Ces éléments n'ont pas pu être cherchés, leur fichier est introuvable ou illisible :",
		},
		metadata: {
			title: "Fiche de « {{title}} »",
			type: "Type",
			noType: "Non précisé, traité comme un chapitre",
			unknownType: "{{type}} (inconnu, traité comme un chapitre)",
			status: "Statut",
			statuses: {
				draft: "Brouillon",
				revised: "Révisé",
				final: "Final",
			},
			none: "Aucun",
			pov: "Point de vue",
			noteWithoutId: "{{title}} (identifiant absent, non valide ou en double)",
			povNotFound:
				"Aucune note n'a cet identifiant. La valeur est gardée telle quelle dans le fichier.",
			summary: "Résumé",
			labels: "Étiquettes",
			addLabel: "Ajouter une étiquette",
			labelHint: "Entrée pour ajouter",
			removeLabel: "Retirer l'étiquette « {{label}} »",
			invalidHeader:
				"L'en-tête de ce document est invalide. Corrigez son fichier dans un éditeur de texte pour modifier sa fiche.",
			unreadable:
				"Ce champ a une forme que Passage ne sait pas modifier. Il est gardé tel quel dans le fichier.",
			changed:
				"Ce champ a changé hors de Passage. Sa nouvelle valeur est affichée",
			labelFailed: "Impossible d'ajouter l'étiquette en cours de saisie",
			summaryProblems: {
				conflict:
					"Le résumé de « {{title}} » a aussi changé hors de Passage. Choisissez la version à garder dans la fiche du document.",
				failed:
					"Impossible d'enregistrer le résumé de « {{title}} ». Votre texte est gardé dans la fiche du document.",
			},
			conflict: {
				description: "Le résumé a aussi changé hors de Passage :",
				empty: "(vide)",
				take: "Reprendre celui-ci",
				keep: "Garder le mien",
			},
		},
		counter: {
			document: "Document affiché",
			element: "« {{title}} » et son contenu",
			book: "Tome « {{title}} »",
			selection: "Sélection",
			words: "Mots",
			characters: "Signes, espaces comprises",
			charactersWithoutSpaces: "Signes, hors espaces",
		},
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
