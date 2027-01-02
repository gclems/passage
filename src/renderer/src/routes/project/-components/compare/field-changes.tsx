import type { FieldChange } from "@shared/compare-documents";
import { DOCUMENT_TYPES } from "@shared/document-fields";
import { DEFAULT_STATUSES } from "@shared/project-config";
import { useTranslation } from "react-i18next";

import {
	AddedMark,
	type ChangeNames,
	RemovedMark,
} from "@/routes/project/-components/compare/compared-row";

/** Ancienne et nouvelle valeur du titre et des champs de la fiche. */
function FieldChanges({
	fields,
	hasOtherFields,
	names,
}: {
	fields: FieldChange[];
	hasOtherFields: boolean;
	names: ChangeNames;
}) {
	const { t } = useTranslation();
	const display = (field: FieldChange["field"], value: string): string => {
		const type = DOCUMENT_TYPES.find((type) => type === value);
		if (field === "type" && type) return t(`project.structure.types.${type}`);
		const status = DEFAULT_STATUSES.find((status) => status === value);
		if (field === "status" && status) {
			return t(`project.metadata.statuses.${status}`);
		}
		return value;
	};

	if (fields.length === 0 && !hasOtherFields) return null;
	return (
		<section className="space-y-1 border-border border-b pb-4 text-sm">
			<h4 className="font-semibold">{t("project.compare.fields")}</h4>
			<dl className="space-y-1">
				{fields.map(({ field, before, after }) => (
					<div
						key={field}
						className="grid grid-cols-[7.5rem_minmax(0,1fr)] gap-x-4"
					>
						<dt className="text-xs">
							{field === "title"
								? t("project.compare.title")
								: t(`project.metadata.${field}`)}
						</dt>
						<dd className="wrap-anywhere select-text whitespace-pre-wrap">
							{before !== "" && (
								<>
									<span className="sr-only">{names.removed} : </span>
									<RemovedMark>{display(field, before)}</RemovedMark>{" "}
								</>
							)}
							{after !== "" && (
								<>
									<span className="sr-only">{names.added} : </span>
									<AddedMark>{display(field, after)}</AddedMark>
								</>
							)}
						</dd>
					</div>
				))}
			</dl>
			{hasOtherFields && <p>{t("project.compare.otherFields")}</p>}
		</section>
	);
}

export { FieldChanges };
