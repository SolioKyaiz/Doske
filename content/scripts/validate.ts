/**
 * Checks the phrase sheet export (content/phrases.csv) before anything is published.
 * Errors block publishing; warnings are listed for a native speaker to look at.
 *
 *   npm run content:validate            # validates content/phrases.csv
 *   npm run content:validate -- my.csv  # validates another export
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { parse } from "csv-parse/sync";
import { isKyrgyzLetter, transliterate } from "@doske/shared";

export const COLUMNS = [
  "ID", "Situation", "Kyrgyz", "Latin", "English", "Formality", "Talking to", "Family",
  "Syllables", "Usage note", "Culture note", "Answers (IDs)", "Audio", "Status",
] as const;

type Column = (typeof COLUMNS)[number];
export type PhraseRow = Record<Column, string>;

const REQUIRED: Column[] = ["ID", "Situation", "Kyrgyz", "Latin", "English", "Formality", "Talking to", "Syllables", "Status"];
const FORMALITY = new Set(["casual", "formal", "neutral"]);
const TALKING_TO = new Set(["one person", "a group", "anyone"]);
const AUDIO = new Set(["", "recorded", "cloned"]);
const STATUS = new Set(["Draft", "Needs check", "Ready"]);
const ID_PATTERN = /^[A-Z]{2}-\d{2,4}$/;
// Kyrgyz letters plus the spacing and punctuation a phrase may carry.
const ALLOWED_NON_LETTERS = new Set([" ", "?", "!", ",", ".", "-", "—", ":", ";", "«", "»", "(", ")"]);

export interface Issue {
  row: number; // sheet row number (header = 1)
  id: string;
  message: string;
}

export interface Report {
  errors: Issue[];
  warnings: Issue[];
}

const lettersOnly = (text: string) =>
  text.toLowerCase().split(/\s+/).map((w) => [...w].filter(isKyrgyzLetter).join("")).filter(Boolean);

export function validatePhrases(rows: PhraseRow[]): Report {
  const errors: Issue[] = [];
  const warnings: Issue[] = [];
  const ids = new Map<string, number>();
  const familyForms = new Map<string, Map<string, string>>();

  rows.forEach((row, index) => {
    const sheetRow = index + 2;
    const id = row.ID?.trim() ?? "";
    const error = (message: string) => errors.push({ row: sheetRow, id, message });
    const warn = (message: string) => warnings.push({ row: sheetRow, id, message });

    for (const col of REQUIRED) if (!row[col]?.trim()) error(`"${col}" is empty`);

    if (id && !ID_PATTERN.test(id)) error(`ID "${id}" should look like GR-01`);
    if (id && ids.has(id)) error(`ID "${id}" is also used on row ${ids.get(id)}`);
    if (id) ids.set(id, sheetRow);

    if (row.Formality && !FORMALITY.has(row.Formality)) error(`Formality "${row.Formality}" is not casual, formal or neutral`);
    if (row["Talking to"] && !TALKING_TO.has(row["Talking to"])) error(`"Talking to" is "${row["Talking to"]}"`);
    if (!AUDIO.has(row.Audio ?? "")) error(`Audio "${row.Audio}" is not recorded or cloned`);
    if (row.Status && !STATUS.has(row.Status)) error(`Status "${row.Status}" is not Draft, Needs check or Ready`);

    const kyrgyz = row.Kyrgyz ?? "";
    const stray = [...kyrgyz].filter((ch) => !isKyrgyzLetter(ch) && !ALLOWED_NON_LETTERS.has(ch));
    if (stray.length) error(`Kyrgyz text has characters outside the Kyrgyz alphabet: ${[...new Set(stray)].join(" ")}`);

    if (kyrgyz && row.Latin && transliterate(kyrgyz) !== row.Latin) {
      error(`Latin "${row.Latin}" does not match the spelling rules; expected "${transliterate(kyrgyz)}"`);
    }

    if (kyrgyz && row.Syllables) {
      const words = lettersOnly(kyrgyz);
      const joined = row.Syllables.toLowerCase().split(/\s+/).map((w) => w.replace(/-/g, "")).filter(Boolean);
      if (words.join(" ") !== joined.join(" ")) {
        error(`Syllables "${row.Syllables}" do not join back into "${words.join(" ")}"`);
      }
    }

    if (row.Family) {
      const key = `${row.Formality} / ${row["Talking to"]}`;
      const forms = familyForms.get(row.Family) ?? new Map<string, string>();
      if (forms.has(key)) error(`Family "${row.Family}" already has a ${key} form (${forms.get(key)})`);
      forms.set(key, id);
      familyForms.set(row.Family, forms);
    }

    if (row.Status === "Needs check") warn("marked Needs check");
  });

  rows.forEach((row, index) => {
    for (const answer of (row["Answers (IDs)"] ?? "").split(/[,\s]+/).filter(Boolean)) {
      if (!ids.has(answer)) errors.push({ row: index + 2, id: row.ID, message: `answer ${answer} is not an ID in the sheet` });
      if (answer === row.ID) errors.push({ row: index + 2, id: row.ID, message: "a phrase cannot answer itself" });
    }
  });

  return { errors, warnings };
}

export function readPhraseCsv(path: string): PhraseRow[] {
  const csv = readFileSync(path, "utf8");
  const rows = parse(csv, { columns: true, skip_empty_lines: true, trim: true }) as PhraseRow[];
  const header = Object.keys(rows[0] ?? {});
  const missing = COLUMNS.filter((c) => !header.includes(c));
  if (missing.length) throw new Error(`The CSV is missing columns: ${missing.join(", ")}`);
  return rows;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const path = process.argv[2] ?? join(import.meta.dirname, "../phrases.csv");
  const rows = readPhraseCsv(path);
  const { errors, warnings } = validatePhrases(rows);
  for (const w of warnings) console.log(`warning  row ${w.row} ${w.id}: ${w.message}`);
  for (const e of errors) console.log(`ERROR    row ${e.row} ${e.id}: ${e.message}`);
  console.log(`\n${rows.length} phrases, ${errors.length} errors, ${warnings.length} warnings`);
  process.exit(errors.length ? 1 : 0);
}
