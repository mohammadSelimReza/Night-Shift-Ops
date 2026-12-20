import { describe, it, expect } from "vitest";
import { monogram, portraitId, portraitUrl } from "./portrait";

describe("portraitId", () => {
  it("slugs a speaker name", () => {
    expect(portraitId("Mayor Odessa")).toBe("mayor-odessa");
  });

  it("collapses extra spaces and trims the ends", () => {
    expect(portraitId("  Old   Tom  ")).toBe("old-tom");
  });

  it("drops apostrophes instead of splitting on them", () => {
    expect(portraitId("Tom's Forge")).toBe("toms-forge");
    expect(portraitId("Tom’s Forge")).toBe("toms-forge");
  });

  it("strips accents", () => {
    expect(portraitId("Élodie Brûlé")).toBe("elodie-brule");
  });

  it("keeps digits and turns other symbols into one hyphen", () => {
    expect(portraitId("Guard #2 (North)")).toBe("guard-2-north");
  });
});

describe("monogram", () => {
  it("is the first letter, upper-cased", () => {
    expect(monogram("Mayor Odessa")).toBe("M");
    expect(monogram("pip")).toBe("P");
  });

  it("skips leading quotes and spaces", () => {
    expect(monogram("  “Pip”")).toBe("P");
  });

  it("falls back to ? for a name without letters", () => {
    expect(monogram("")).toBe("?");
  });
});

describe("portraitUrl", () => {
  it("points into the public portraits folder", () => {
    expect(portraitUrl("mayor-odessa")).toBe("/assets/portraits/mayor-odessa.png");
  });
});
