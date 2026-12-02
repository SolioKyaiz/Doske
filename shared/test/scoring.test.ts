import { describe, expect, it } from "vitest";
import { editDistance, normalize, scoreAttempt, wordErrorRate } from "../src/scoring";

describe("normalize", () => {
  it("drops punctuation and case", () => {
    expect(normalize("Саламатсызбы!")).toEqual(["саламатсызбы"]);
    expect(normalize("Бул канча турат?")).toEqual(["бул", "канча", "турат"]);
  });

  it("unifies Latin look-alike letters inside Cyrillic words", () => {
    // "рахмaт" with a Latin "a"
    expect(normalize("рахмaт")).toEqual(["рахмат"]);
  });
});

describe("editDistance", () => {
  it("counts letter edits", () => {
    expect(editDistance("рахмат", "рахмат")).toBe(0);
    expect(editDistance("рахмат", "рахмет")).toBe(1);
    expect(editDistance("", "абв")).toBe(3);
  });
});

describe("scoreAttempt", () => {
  it("gives 100 and all green for an exact match", () => {
    const r = scoreAttempt("Бул канча турат?", "бул канча турат");
    expect(r.score).toBe(100);
    expect(r.words.map((w) => w.mark)).toEqual(["green", "green", "green"]);
  });

  it("marks a slightly wrong word amber and keeps the others green", () => {
    const r = scoreAttempt("Жакшы барыңыз", "жакшы барыныс"); // ң heard as н, з as с
    expect(r.words[0]!.mark).toBe("green");
    expect(r.words[1]!.mark).toBe("amber");
    expect(r.score).toBeGreaterThan(80);
    expect(r.score).toBeLessThan(100);
  });

  it("marks a missed word red with nothing heard", () => {
    const r = scoreAttempt("Сиздин атыңыз ким?", "атыңыз ким");
    expect(r.words[0]).toMatchObject({ expected: "сиздин", heard: null, mark: "red" });
    expect(r.words.slice(1).every((w) => w.mark === "green")).toBe(true);
  });

  it("keeps extra words separate without lowering the score", () => {
    const r = scoreAttempt("Рахмат", "эээ рахмат");
    expect(r.score).toBe(100);
    expect(r.extraWords).toEqual(["эээ"]);
  });

  it("scores an empty transcript as 0", () => {
    expect(scoreAttempt("Рахмат", "").score).toBe(0);
  });

  it("compares against the transliteration when the recogniser answers in Latin letters", () => {
    expect(scoreAttempt("Жакшы бар", "jakshy bar").score).toBe(100);
  });
});

describe("wordErrorRate", () => {
  it("is 0 for a perfect transcript and counts each word error", () => {
    expect(wordErrorRate("бул канча турат", "бул канча турат")).toBe(0);
    expect(wordErrorRate("бул канча турат", "бул канча")).toBeCloseTo(1 / 3);
    expect(wordErrorRate("бул канча турат", "бул канчы турат")).toBeCloseTo(1 / 3);
  });
});
