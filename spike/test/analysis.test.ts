import { describe, expect, it } from "vitest";
import { appVerdict, summarize, type ScoredRecording } from "../analysis";

const rec = (over: Partial<ScoredRecording>): ScoredRecording => ({
  file: "f.m4a", phraseId: "TH-01", speaker: "s", speakerType: "learner", humanLabel: "good",
  expected: "рахмат", transcript: "рахмат", score: 100, wer: 0, ...over,
});

describe("appVerdict", () => {
  it("maps scores to the three labels", () => {
    expect(appVerdict(90)).toBe("good");
    expect(appVerdict(70)).toBe("acceptable");
    expect(appVerdict(40)).toBe("wrong");
  });
});

describe("summarize", () => {
  const rows = [
    rec({ speakerType: "native", humanLabel: "good", score: 100, wer: 0 }),
    rec({ speakerType: "native", humanLabel: "good", score: 90, wer: 0.5 }),
    rec({ humanLabel: "acceptable", score: 70 }),
    rec({ humanLabel: "wrong", score: 30 }),
    rec({ humanLabel: "wrong", score: 88 }), // the scorer missed this one
  ];
  const s = summarize(rows);

  it("averages the native word error rate", () => expect(s.nativeMeanWer).toBeCloseTo(0.25));
  it("counts agreement with the human ear", () => expect(s.agreement).toBeCloseTo(4 / 5));
  it("fills the confusion table", () => {
    expect(s.confusion.wrong).toEqual({ good: 1, acceptable: 0, wrong: 1 });
    expect(s.confusion.good.good).toBe(2);
  });
  it("reports precision and recall for catching wrong attempts", () => {
    const at60 = s.sweep.find((p) => p.threshold === 60)!;
    expect(at60.precision).toBe(1); // only the 30 is flagged, and it is wrong
    expect(at60.recall).toBe(0.5); // one of two wrong attempts caught
  });
});
