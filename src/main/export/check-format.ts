import type { ExportFormat } from "../../preload/exporter";
import { ExportError } from "./export-error";

const FORMATS: ExportFormat[] = ["docx", "epub"];

/** Refuse un format inconnu : la demande vient du renderer. */
export function checkFormat(format: ExportFormat): void {
	if (!FORMATS.includes(format)) throw new ExportError("unknown", "format");
}
