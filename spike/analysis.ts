/** Turns scored recordings into the numbers the week-1 decision (and thesis chapter 4) needs. */

export type Label = "good" | "acceptable" | "wrong";
export type SpeakerType = "native" | "learner";

export interface ScoredRecording {
  file: string;
  phraseId: string;
  speaker: string;
  speakerType: SpeakerType;
  humanLabel: Label;
  expected: string;
  transcript: string;
  score: number; // 0..100 from scoreAttempt
  wer: number; // word error rate vs the expected phrase
}

export interface Summary {
  recordings: number;
  nativeMeanWer: number | null; // how well Scribe hears Kyrgyz said correctly
  meanScoreByLabel: Record<Label, number | null>;
  confusion: Record<Label, Record<Label, number>>; // confusion[human][app]
  agreement: number | null; // share where app verdict = human label
  sweep: { threshold: number; precision: number | null; recall: number | null }[]; // for catching "wrong"
}

const LABELS: Label[] = ["good", "acceptable", "wrong"];
const mean = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null);

export function appVerdict(score: number, green = 85, amber = 60): Label {
  if (score >= green) return "good";
  if (score >= amber) return "acceptable";
  return "wrong";
}

export function summarize(rows: ScoredRecording[], green = 85, amber = 60): Summary {
  const confusion = Object.fromEntries(
    LABELS.map((h) => [h, Object.fromEntries(LABELS.map((a) => [a, 0])) as Record<Label, number>]),
  ) as Record<Label, Record<Label, number>>;
  for (const r of rows) confusion[r.humanLabel][appVerdict(r.score, green, amber)]++;

  const agreeing = LABELS.reduce((sum, l) => sum + confusion[l][l], 0);

  // Precision/recall for flagging a recording as wrong when score < threshold.
  const sweep = [];
  for (let threshold = 40; threshold <= 95; threshold += 5) {
    const flagged = rows.filter((r) => r.score < threshold);
    const truePositives = flagged.filter((r) => r.humanLabel === "wrong").length;
    const actualWrong = rows.filter((r) => r.humanLabel === "wrong").length;
    sweep.push({
      threshold,
      precision: flagged.length ? truePositives / flagged.length : null,
      recall: actualWrong ? truePositives / actualWrong : null,
    });
  }

  return {
    recordings: rows.length,
    nativeMeanWer: mean(rows.filter((r) => r.speakerType === "native").map((r) => r.wer)),
    meanScoreByLabel: Object.fromEntries(
      LABELS.map((l) => [l, mean(rows.filter((r) => r.humanLabel === l).map((r) => r.score))]),
    ) as Record<Label, number | null>,
    confusion,
    agreement: rows.length ? agreeing / rows.length : null,
    sweep,
  };
}
