import { readFileSync } from "node:fs";
import { join } from "node:path";
import { parse } from "csv-parse/sync";
import { describe, expect, it } from "vitest";
import { transliterate } from "../src/translit";

describe("transliterate", () => {
  it.each([
    ["жакшы", "jakshy"],
    ["рахмат", "rakhmat"],
    ["саламатсызбы", "salamatsyzby"],
    ["көрүшкөнчө", "körüshkönchö"],
    ["кандай", "kanday"],
    ["атың", "atyng"],
    ["Шайыр", "Shayyr"],
    ["ЖАКШЫ", "JAKSHY"],
    ["Чоң рахмат", "Chong rakhmat"],
  ])("%s → %s", (ky, latin) => expect(transliterate(ky)).toBe(latin));

  it("writes е as ye only at the start of a word", () => {
    expect(transliterate("ешек")).toBe("yeshek");
    expect(transliterate("Ден")).toBe("Den");
    expect(transliterate("эмес")).toBe("emes");
  });

  it("keeps punctuation and spacing", () => {
    expect(transliterate("Бул канча турат?")).toBe("Bul kancha turat?");
  });

  it("agrees with every Latin spelling Islambek wrote in the phrase sheet", () => {
    const csv = readFileSync(join(import.meta.dirname, "../../content/phrases.csv"), "utf8");
    const rows = parse(csv, { columns: true, skip_empty_lines: true }) as Record<string, string>[];
    expect(rows.length).toBeGreaterThan(20);
    for (const row of rows) expect(transliterate(row.Kyrgyz!), row.ID).toBe(row.Latin);
  });
});
