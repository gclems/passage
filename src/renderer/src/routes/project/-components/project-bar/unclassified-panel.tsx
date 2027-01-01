import { Add01Icon } from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";
import { isDocumentId } from "@shared/manuscript";
import { insertEntry } from "@shared/manuscript-operations";
import { useTranslation } from "react-i18next";
import { Button } from "shanty-ui";

import { DocumentButton } from "@/routes/project/-components/project-bar/document-button";
import { updateManuscript } from "@/routes/project/-hooks/manuscript-files";
import type { Book } from "@/routes/project/-hooks/use-books";
import { useRunStructure } from "@/routes/project/-hooks/use-run-structure";

/** Fichiers .md du dossier du tome que son manuscript.yaml ne liste pas. */
function UnclassifiedPanel({ book }: { book: Book }) {
	const { t } = useTranslation();
	const run = useRunStructure();

	return (
		<ul>
			{book.unclassified.map(({ id, filePath, title }) => {
				const label = isDocumentId(id)
					? t("project.structure.classify", { title })
					: t("project.structure.unsupportedName");
				return (
					<li key={id} className="flex min-h-8 items-center gap-x-1 px-1">
						<DocumentButton path={filePath} title={title} />
						<Button
							square
							size="sm"
							variant="ghost"
							aria-label={label}
							title={label}
							disabled={!isDocumentId(id)}
							onClick={() =>
								run(
									updateManuscript(book.name, (manuscript) =>
										insertEntry(manuscript, id, { place: "end" }),
									),
								)
							}
						>
							<HugeiconsIcon icon={Add01Icon} size={16} />
						</Button>
					</li>
				);
			})}
		</ul>
	);
}

export { UnclassifiedPanel };
