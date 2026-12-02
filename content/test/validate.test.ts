import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { readPhraseCsv, validatePhrases, type PhraseRow } from "../scripts/validate";

const good: PhraseRow = {
  ID: "TH-01", Situation: "Thanks", Kyrgyz: "Рахмат", Latin: "Rakhmat", English: "Thank you",
  Formality: "neutral", "Talking to": "anyone", Family: "", Syllables: "рах-мат", "Usage note": "",
  "Culture note": "", "Answers (IDs)": "", Audio: "", Status: "Draft",
};

const messages = (rows: PhraseRow[]) => validatePhrases(rows).errors.map((e) => e.message);

describe("validatePhrases", () => {
  it("passes the real sheet export", () => {
    const rows = readPhraseCsv(join(import.meta.dirname, "../phrases.csv"));
    expect(validatePhrases(rows).errors).toEqual([]);
  });

  it("catches a duplicate ID", () => {
    expect(messages([good, { ...good }])).toContain('ID "TH-01" is also used on row 2');
  });

  it("catches a Latin spelling that breaks the rules", () => {
    expect(messages([{ ...good, Latin: "Rahmat" }])[0]).toMatch(/expected "Rakhmat"/);
  });

  it("catches syllables that do not join back into the phrase", () => {
    expect(messages([{ ...good, Syllables: "рах-ма" }])[0]).toMatch(/do not join back/);
  });

  it("catches Latin letters typed into the Kyrgyz column", () => {
    expect(messages([{ ...good, Kyrgyz: "Рахмaт" }])[0]).toMatch(/outside the Kyrgyz alphabet: a/);
  });

  it("catches two family members with the same formality and audience", () => {
    const a = { ...good, ID: "BY-06", Kyrgyz: "Жакшы бар", Latin: "Jakshy bar", Syllables: "жак-шы бар", Formality: "casual", "Talking to": "one person", Family: "jakshy-bar" };
    const b = { ...a, ID: "BY-07" };
    expect(messages([a, b])[0]).toMatch(/already has a casual \/ one person form/);
  });

  it("catches an answer that points nowhere", () => {
    expect(messages([{ ...good, "Answers (IDs)": "TH-99" }])).toContain("answer TH-99 is not an ID in the sheet");
  });

  it("warns about rows marked Needs check", () => {
    expect(validatePhrases([{ ...good, Status: "Needs check" }]).warnings).toHaveLength(1);
  });
});
