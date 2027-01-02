import type { Translation } from "./en";

export const fr = {
	menu: {
		file: "Fichier",
		openProject: "Ouvrir un projet…",
		createVersion: "Créer une version…",
		versions: "Versions…",
		preview: "Prévisualiser",
		export: "Exporter…",
		closeProject: "Fermer le projet",
		settings: "Paramètres…",
		language: "Langue de l'interface",
		textLanguage: "Langue du texte",
		typography: "Typographie française automatique",
		focusMode: "Mode concentration",
		typewriter: "Défilement « machine à écrire »",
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
		checkingProgress: "Recherche de mises à jour…",
		downloadingProgress: "Téléchargement de Passage {{version}}…",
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
			invalidConfig:
				"Le fichier .passage du projet est invalide. Il n'a pas été modifié.",
			contentChanged:
				"Le contenu du tome a changé depuis la confirmation. Rien n'a été supprimé.",
			alreadyExists: "Un élément du même nom existe déjà",
			notFound: "Fichier ou dossier introuvable",
			permissionDenied:
				"Passage n'a pas l'autorisation d'accéder à cet emplacement",
			diskFull: "L'espace disque est insuffisant",
			unknown: "Une erreur inattendue s'est produite",
		},
		categories: {
			manuscript: "Manuscrit",
			notes: "Notes",
			unclassified: "Non classés ({{total}})",
			trash: "Corbeille ({{total}})",
		},
		panel: {
			filter: "Filtrer les titres",
			noMatch: "Aucun titre ne correspond.",
			words_one: "{{count, number}} mot",
			words_other: "{{count, number}} mots",
		},
		books: {
			list: "Tomes du projet",
			none: "Aucun tome",
			position: "Tome {{position, number}} sur {{total, number}}",
			chapters_one: "{{count, number}} chapitre",
			chapters_other: "{{count, number}} chapitres",
			new: "Nouveau tome",
			field: "Titre du tome",
			missing: "Dossier introuvable",
			missingHint:
				"Le dossier de ce tome est introuvable. S'il a été déplacé, remettez-le dans le dossier books du projet ; sinon, vous pouvez retirer le tome de la liste.",
			unlisted: "(hors de l'ordre)",
			unlistedHint:
				"Le dossier de ce tome est dans le projet, mais pas dans l'ordre des tomes. Il est affiché à la fin ; le déplacer l'y ajoute.",
			delete: {
				title: "Supprimer le tome « {{title}} » ?",
				description:
					"Son dossier sera envoyé à la corbeille de votre ordinateur, avec tous ses textes, y compris les non classés et ceux de sa corbeille.",
				confirm: "Supprimer le tome",
			},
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
			newNoteIn: "Nouvelle note dans « {{title}} »",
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
			compare: "Comparer les deux versions",
			hideComparison: "Masquer la comparaison",
			onDisk: "Hors de Passage",
			inEditor: "Ma version",
			outdated:
				"Le fichier a encore changé depuis cette comparaison. Relisez-la avant de choisir.",
			refresh: "Actualiser la comparaison",
			settled:
				"Le fichier a encore changé : il n'y a plus rien à choisir, et votre texte est gardé.",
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
		compare: {
			with: "Comparer avec",
			current: "État actuel",
			currentName: "l'état actuel",
			version: "{{title}}, {{date}}",
			quoted: "« {{title}} »",
			loadOlder: "Chercher des versions plus anciennes",
			direction: "Changements de {{before}} à {{after}}.",
			unsaved: "Vos modifications non enregistrées sont comprises.",
			running: "Comparaison…",
			failed: "Impossible de comparer ces deux textes.",
			absent: "Ce document n'est dans aucune des deux versions.",
			created:
				"Ce document n'existait pas dans {{name}} : il a été créé après.",
			deleted:
				"Ce document n'existe plus dans {{name}} : il a été supprimé avant.",
			deletedNow:
				"Ce document n'existe plus dans le projet : il a été supprimé depuis.",
			deletedUnsaved:
				"Le fichier de ce document n'existe plus dans le projet, mais l'éditeur garde vos modifications non enregistrées.",
			removed: "Supprimé",
			added: "Ajouté",
			changes: {
				text: "Modifié",
				typography: "Typographie",
				format: "Mise en forme",
				quote: "Citation",
			},
			typographyHint:
				"Typographie : le texte se lit pareil, mais une espace, une apostrophe ou un caractère invisible diffère.",
			quoteHint:
				"Citation : le paragraphe est entré dans une citation ou en est sorti, ou deux citations ont été réunies ou séparées.",
			region: "Comparaison des deux textes",
			invisible: "caractère invisible",
			count_one: "{{count, number}} changement",
			count_other: "{{count, number}} changements",
			position: "Changement {{position, number}} sur {{total, number}}",
			previous: "Précédent",
			next: "Suivant",
			unfold_one: "{{count, number}} paragraphe inchangé : afficher",
			unfold_other: "{{count, number}} paragraphes inchangés : afficher",
			fold_one: "{{count, number}} paragraphe inchangé : masquer",
			fold_other: "{{count, number}} paragraphes inchangés : masquer",
			same: "Le texte est identique.",
			onlyWrittenDifferently:
				"Le texte est le même. Seule sa disposition dans le fichier diffère (retours à la ligne, lignes vides…).",
			fields: "Titre et fiche",
			title: "Titre",
			otherFields:
				"D'autres informations de l'en-tête du fichier, que Passage n'affiche pas, ont changé.",
		},
		versions: {
			createAction: "Créer une version…",
			historyAction: "Versions…",
			close: "Fermer",
			retry: "Réessayer",
			defaultTitle: "Version du {{date}}",
			backupTitle:
				"Sauvegarde automatique avant de restaurer « {{title}} » ({{date}})",
			restoredTitle: "Restauration de « {{title}} » ({{date}})",
			create: {
				title: "Créer une version",
				description:
					"Une version garde l'état actuel de tout le projet : vous pourrez la relire et y revenir. Elle reste sur cet ordinateur, dans le dossier du projet.",
				name: "Nom de la version (facultatif)",
				submit: "Créer la version",
				running: "Création de la version…",
				done: "Version créée",
				unchanged:
					"Rien n'a changé depuis la dernière version : il n'y a pas de nouvelle version à créer.",
			},
			history: {
				title: "Versions du projet",
				loading: "Lecture des versions…",
				empty: "Ce projet n'a pas encore de version.",
				emptyHint:
					"Créez-en une avant un grand changement, ou à la fin d'une séance : vous pourrez toujours relire et retrouver ce texte.",
				more: "Afficher les versions plus anciennes",
				open: "Ouvrir",
				openLabel: "Ouvrir « {{title}} », {{date}}",
				deleted: "{{title}} (supprimé)",
				others_one: "et {{count, number}} autre",
				others_other: "et {{count, number}} autres",
				changes: {
					document: "{{title}}",
					structure: "Structure de « {{title}} »",
					category: "Catégorie « {{title}} »",
					settings: "Réglages du projet",
					other: "{{title}}",
				},
			},
			view: {
				back: "Retour aux versions",
				documents: "Documents de la version",
				choose: "Choisissez un document pour le relire.",
				noDocument: "Cette version ne contient aucun document.",
				emptyText: "Ce document était vide.",
				readOnly: "Lecture seule",
				compare: "Comparer…",
				read: "Revenir au texte",
				restoreDocument: "Restaurer ce document…",
				restoreProject: "Restaurer tout le projet…",
				sections: {
					book: "{{title}}",
					unclassified: "{{title}} : non classés",
					trash: "{{title}} : corbeille",
					category: "Notes : {{title}}",
				},
			},
			restore: {
				documentTitle: "Restaurer « {{title}} » ?",
				projectTitle: "Restaurer tout le projet ?",
				documentDescription:
					"Le texte et la fiche de ce document redeviendront ceux de la version « {{version}} » ({{date}}). Le reste du projet ne change pas.",
				projectDescription:
					"Les textes, les notes et la structure redeviendront ceux de la version « {{version}} » ({{date}}). Ce qui a été ajouté depuis sera retiré du projet.",
				backup:
					"Rien n'est perdu : l'état actuel est d'abord gardé dans une nouvelle version, où vous pourrez le retrouver.",
				confirm: "Restaurer",
				running: "Restauration…",
				documentDone: "« {{title}} » a été restauré",
				projectDone: "Le projet a été restauré",
				notRecorded:
					"Passage n'a pas pu garder l'état restauré dans une version. Créez-en une.",
				unchanged:
					"Rien à restaurer : le contenu est déjà celui de cette version.",
				partial:
					"La restauration s'est arrêtée en chemin : une partie des fichiers seulement est restaurée. L'état précédent est gardé dans la version la plus récente ; vous pouvez réessayer, ou restaurer celle-ci.",
			},
			excluded:
				"Attention : ces éléments ne sont pas gardés dans les versions. Un réglage du dossier du projet, fait avec un autre logiciel, les exclut. Gardez-en une copie ailleurs :",
			conflict:
				"Opération annulée : choisissez d'abord quelle version garder des textes modifiés hors de Passage.",
			saveFailed:
				"Opération annulée : ces textes, ou leur fiche, n'ont pas pu être enregistrés. Réglez d'abord ce problème :",
			errors: {
				insideRepository:
					"Le dossier de ce projet est dans un dossier plus grand, dont l'historique est déjà suivi par un autre logiciel. Pour utiliser les versions, déplacez le projet hors de ce dossier.",
				repositoryBusy:
					"Un autre logiciel a commencé une opération sur l'historique de ce projet et ne l'a pas finie. Terminez-la ou annulez-la dans ce logiciel, puis réessayez.",
				locked:
					"Un autre logiciel utilise l'historique de ce projet. Attendez qu'il ait fini, puis réessayez. S'il s'est arrêté brusquement, réessayez dans dix minutes.",
				unsupportedRepository:
					"L'historique de ce projet a été créé par un autre logiciel, sous une forme que Passage ne peut pas utiliser sans risque. Rien n'a été modifié.",
				linkedFolder:
					"Un dossier ou un fichier de ce projet est un raccourci vers un autre endroit : il manquerait dans les versions. Rien n'a été modifié. Remplacez-le par le vrai dossier ou fichier, puis réessayez.",
				damaged:
					"Une partie de l'historique de ce projet manque ou est abîmée. Vos textes actuels ne sont pas touchés.",
				versionNotFound: "Cette version ou ce document est introuvable.",
				bookMissing:
					"Le tome de ce document n'est plus dans le projet : restaurez plutôt tout le projet.",
				notAProject:
					"Cette version ne contient pas un projet Passage complet. Vous pouvez restaurer ses documents un par un.",
				newerFormat:
					"Cette version a été créée avec une version plus récente de Passage. Mettez Passage à jour pour la restaurer.",
				unsafePath:
					"Un fichier à restaurer a un nom ou un emplacement que cet ordinateur n'accepte pas, ou passe par un raccourci.",
				filesChanged:
					"Un fichier a changé pendant la restauration. Il n'a pas été remplacé.",
				fileInUse:
					"Un fichier est retenu par un autre logiciel (Word, antivirus, OneDrive…). Fermez-le ou patientez, puis réessayez.",
				permissionDenied:
					"Passage n'a pas l'autorisation d'écrire dans le dossier du projet.",
				diskFull: "L'espace disque est insuffisant.",
				gitUnavailable:
					"Un composant de Passage manque ou est bloqué, peut-être par un antivirus. Réinstallez Passage si le problème persiste.",
				noProject: "Aucun projet n'est ouvert dans cette fenêtre.",
				unknown: "Une erreur inattendue s'est produite.",
			},
		},
		preview: {
			action: "Prévisualiser",
			title: "Aperçu de « {{title}} »",
			titleNoBook: "Aperçu",
			noBook: "Ce projet n'a aucun tome à prévisualiser.",
			book: "Tome",
			formats: {
				docx: "Word",
				epub: "Livre numérique",
			},
			outline: "Sommaire",
			content: "Texte du tome",
			pagination: {
				docx: "Le découpage réel en pages dépendra de Word : ici, une feuille peut être plus haute qu'une page.",
				epub: "La police, la taille du texte et le découpage en pages dépendront de la liseuse.",
			},
			loading: "Préparation de l'aperçu…",
			missing:
				"Le fichier de ces documents est introuvable ou illisible. Ils ne sont pas dans l'aperçu :",
			conflict:
				"L'aperçu n'a pas pu s'afficher : choisissez d'abord quelle version garder des textes modifiés hors de Passage.",
			saveFailed:
				"L'aperçu n'a pas pu s'afficher : ces textes n'ont pas pu être enregistrés.",
			emptyBook: "Ce tome n'a aucun document à prévisualiser.",
			retry: "Réessayer",
			close: "Fermer",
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
			focusMode: "Mode concentration ({{shortcut}})",
			typewriter:
				"Défilement « machine à écrire » : garder la ligne du curseur au centre",
			leaveFocusMode: "Quitter le mode concentration (Échap)",
			projectBar: "Barre du projet",
			toolBar: "Barre du compteur et de la fiche",
			unsaved: "Des modifications ne sont pas encore enregistrées",
			breadcrumb: "Emplacement du document",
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
