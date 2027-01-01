import { useTranslation } from "react-i18next";

import { readTitle } from "@/routes/project/-hooks/use-save-documents";
import type {
	CreateOutcome,
	RestoreOutcome,
} from "@/routes/project/-hooks/versions";

type Failure = Extract<
	CreateOutcome | RestoreOutcome,
	{ status: "error" | "saveFailed" }
>;

/** Raison d'un échec, à montrer à l'auteur. */
type Problem =
	| {
			code: Extract<Failure, { status: "error" }>["code"];
			/** true si une partie des fichiers est déjà restaurée. */
			partial?: boolean;
	  }
	/** Titres des documents qui n'ont pas pu être enregistrés. */
	| { unsaved: string[] };

async function toProblem(failure: Failure): Promise<Problem> {
	return failure.status === "error"
		? failure
		: { unsaved: await Promise.all(failure.files.map(readTitle)) };
}

function ProblemMessage({ problem }: { problem: Problem }) {
	const { t } = useTranslation();

	if ("unsaved" in problem) {
		return (
			<div role="alert">
				<p>{t("project.versions.saveFailed")}</p>
				<ul className="mt-2 max-h-60 list-disc overflow-auto pl-6">
					{[...new Set(problem.unsaved)].map((title) => (
						<li key={title}>{title}</li>
					))}
				</ul>
			</div>
		);
	}
	return (
		<div role="alert" className="space-y-2">
			<p>{t(`project.versions.errors.${problem.code}`)}</p>
			{problem.partial && <p>{t("project.versions.restore.partial")}</p>}
		</div>
	);
}

export type { Problem };
export { ProblemMessage, toProblem };
