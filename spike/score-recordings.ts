/**
 * Week-1 speech test: can ElevenLabs Scribe + our scorer tell good Kyrgyz pronunciation from bad?
 *
 *   1. Put recordings in spike/recordings/ and list them in spike/manifest.csv
 *      (copy manifest.example.csv). Label each one good / acceptable / wrong by ear BEFORE scoring.
 *   2. Put ELEVENLABS_API_KEY=... in a .env file at the repo root (never commit it).
 *   3. npm run spike:score
 *
 * Transcripts are cached in spike/results/transcripts.csv, so re-running costs nothing.
 * Options: --model scribe_v2 --language ky --green 85 --amber 60
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { basename, join } from "node:path";
import { parse } from "csv-parse/sync";
import { scoreAttempt, wordErrorRate } from "@doske/shared";
import { summarize, type Label, type ScoredRecording, type SpeakerType } from "./analysis";

const ROOT = join(import.meta.dirname, "..");
const SPIKE = import.meta.dirname;
const RESULTS = join(SPIKE, "results");

function option(name: string, fallback: string): string {
  const i = process.argv.indexOf(`--${name}`);
  return i > -1 && process.argv[i + 1] ? process.argv[i + 1]! : fallback;
}

const readCsv = (path: string) => parse(readFileSync(path, "utf8"), { columns: true, skip_empty_lines: true, trim: true }) as Record<string, string>[];

const csvCell = (value: string | number) => {
  const s = String(value);
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};
const writeCsv = (path: string, header: string[], rows: (string | number)[][]) =>
  writeFileSync(path, [header, ...rows].map((r) => r.map(csvCell).join(",")).join("\n") + "\n");

async function transcribe(file: string, model: string, language: string): Promise<string> {
  const key = process.env.ELEVENLABS_API_KEY;
  if (!key) throw new Error("ELEVENLABS_API_KEY is not set. Add it to .env at the repo root.");
  const form = new FormData();
  form.append("model_id", model);
  form.append("language_code", language);
  form.append("file", new Blob([readFileSync(file)]), basename(file));
  const res = await fetch("https://api.elevenlabs.io/v1/speech-to-text", {
    method: "POST",
    headers: { "xi-api-key": key },
    body: form,
  });
  if (!res.ok) throw new Error(`Scribe answered ${res.status} for ${basename(file)}: ${await res.text()}`);
  const body = (await res.json()) as { text?: string };
  return body.text ?? "";
}

async function main() {
  if (existsSync(join(ROOT, ".env"))) process.loadEnvFile(join(ROOT, ".env"));
  const model = option("model", "scribe_v2");
  const language = option("language", "ky");
  const green = Number(option("green", "85"));
  const amber = Number(option("amber", "60"));

  const phrases = new Map(readCsv(join(ROOT, "content/phrases.csv")).map((p) => [p.ID!, p.Kyrgyz!]));
  const manifestPath = join(SPIKE, "manifest.csv");
  if (!existsSync(manifestPath)) throw new Error("spike/manifest.csv not found. Copy manifest.example.csv and fill it in.");
  const manifest = readCsv(manifestPath);

  mkdirSync(RESULTS, { recursive: true });
  const cachePath = join(RESULTS, "transcripts.csv");
  const cache = new Map(existsSync(cachePath) ? readCsv(cachePath).map((r) => [r.file!, r.transcript ?? ""]) : []);

  const scored: ScoredRecording[] = [];
  for (const row of manifest) {
    const expected = phrases.get(row.phrase_id!);
    if (!expected) throw new Error(`${row.file}: phrase ${row.phrase_id} is not in content/phrases.csv`);
    let transcript = cache.get(row.file!);
    if (transcript === undefined) {
      process.stdout.write(`transcribing ${row.file} ... `);
      transcript = await transcribe(join(SPIKE, "recordings", row.file!), model, language);
      cache.set(row.file!, transcript);
      writeCsv(cachePath, ["file", "transcript"], [...cache].map(([f, t]) => [f, t]));
      console.log(transcript);
    }
    scored.push({
      file: row.file!,
      phraseId: row.phrase_id!,
      speaker: row.speaker!,
      speakerType: row.speaker_type as SpeakerType,
      humanLabel: row.human_label as Label,
      expected,
      transcript,
      score: scoreAttempt(expected, transcript, { green: green / 100, amber: amber / 100 }).score,
      wer: wordErrorRate(expected, transcript),
    });
  }

  writeCsv(
    join(RESULTS, "results.csv"),
    ["file", "phrase_id", "speaker", "speaker_type", "human_label", "expected", "transcript", "score", "wer"],
    scored.map((r) => [r.file, r.phraseId, r.speaker, r.speakerType, r.humanLabel, r.expected, r.transcript, r.score, r.wer.toFixed(2)]),
  );

  const s = summarize(scored, green, amber);
  const pct = (x: number | null) => (x === null ? "n/a" : `${Math.round(x * 100)}%`);
  console.log(`\n${s.recordings} recordings scored (model ${model}, language ${language})`);
  console.log(`Scribe word error rate on native speakers: ${pct(s.nativeMeanWer)}`);
  console.log(`Mean score by your label: good ${s.meanScoreByLabel.good?.toFixed(0) ?? "n/a"}, acceptable ${s.meanScoreByLabel.acceptable?.toFixed(0) ?? "n/a"}, wrong ${s.meanScoreByLabel.wrong?.toFixed(0) ?? "n/a"}`);
  console.log(`App agrees with your ear: ${pct(s.agreement)}`);
  console.log("\nyour label → app verdict   good  acceptable  wrong");
  for (const h of ["good", "acceptable", "wrong"] as Label[]) {
    const c = s.confusion[h];
    console.log(`${h.padEnd(26)} ${String(c.good).padStart(4)}  ${String(c.acceptable).padStart(10)}  ${String(c.wrong).padStart(5)}`);
  }
  console.log("\nflag as wrong below   precision  recall");
  for (const p of s.sweep) console.log(`${String(p.threshold).padStart(19)}   ${pct(p.precision).padStart(9)}  ${pct(p.recall).padStart(6)}`);
  console.log(`\nDetails: spike/results/results.csv`);
}

main().catch((err) => {
  console.error(err instanceof Error ? err.message : err);
  process.exit(1);
});
