import { describe, expect, it } from "vitest";
import {
  ageOptions,
  describeDemographic,
  formatAgeRange,
  formatLocationList,
  parseAgeRange,
  parseLocationList,
} from "@/lib/questions/audienceFormat";
import { getRegionsForCountry, NATIONWIDE, SUPPORTED_COUNTRIES } from "@/lib/geo/regions";
import { GENDER_SKEW_OPTIONS } from "@/lib/questions/config";
import { validateAuditReadiness } from "@/lib/questions/validate";
import { brandAudienceSchema } from "@/lib/validation/schemas";

describe("age range", () => {
  it("formats closed and open-ended ranges", () => {
    expect(formatAgeRange({ min: 28, max: 55 })).toBe("28-55");
    expect(formatAgeRange({ min: 25, max: null })).toBe("25+");
  });

  it("parses what the pickers (and earlier typed answers) produce", () => {
    expect(parseAgeRange("28-55")).toEqual({ min: 28, max: 55 });
    expect(parseAgeRange("28 – 55")).toEqual({ min: 28, max: 55 });
    expect(parseAgeRange("28 to 55")).toEqual({ min: 28, max: 55 });
    expect(parseAgeRange("40+")).toEqual({ min: 40, max: null });
  });

  it("rejects backwards, out-of-range and free-text values", () => {
    expect(parseAgeRange("55-28")).toBeNull();
    expect(parseAgeRange("5-10")).toBeNull();
    expect(parseAgeRange("20-99")).toBeNull();
    expect(parseAgeRange("mostly thirty somethings")).toBeNull();
    expect(parseAgeRange(42)).toBeNull();
    expect(parseAgeRange("")).toBeNull();
  });

  it("builds inclusive age lists", () => {
    expect(ageOptions(16, 18)).toEqual([16, 17, 18]);
    expect(ageOptions().length).toBe(55);
  });
});

describe("locations", () => {
  it("accepts arrays and legacy comma-separated text, trimmed and de-duplicated", () => {
    expect(parseLocationList(["Lagos", " Ogun ", "lagos", ""])).toEqual(["Lagos", "Ogun"]);
    expect(parseLocationList("Lagos, Abuja ,  Rivers")).toEqual(["Lagos", "Abuja", "Rivers"]);
    expect(parseLocationList(null)).toEqual([]);
    expect(formatLocationList(["Lagos", "Ogun"])).toBe("Lagos, Ogun");
  });
});

describe("regions data", () => {
  const counts: Record<string, number> = {
    Nigeria: 37, // 36 states + FCT
    "United States": 51, // 50 states + DC
    "United Kingdom": 4,
    Ghana: 16,
    Kenya: 47,
    "South Africa": 9,
    Canada: 13,
    Australia: 8,
    India: 36, // 28 states + 8 union territories
    "United Arab Emirates": 7,
    Germany: 16,
  };

  it("has the right number of regions per country, with no duplicates", () => {
    for (const c of SUPPORTED_COUNTRIES) {
      expect(c.regions.length, c.country).toBe(counts[c.country]);
      expect(new Set(c.regions).size, `${c.country} duplicates`).toBe(c.regions.length);
    }
    expect(SUPPORTED_COUNTRIES.map((c) => c.country).sort()).toEqual(Object.keys(counts).sort());
  });

  it("matches the ways people type a country", () => {
    for (const typed of ["Nigeria", "nigeria", " NIGERIA ", "NG", "Federal Republic of Nigeria"]) {
      expect(getRegionsForCountry(typed)?.country, typed).toBe("Nigeria");
    }
    expect(getRegionsForCountry("USA")?.country).toBe("United States");
    expect(getRegionsForCountry("U.K.")?.country).toBe("United Kingdom");
    expect(getRegionsForCountry("UAE")?.country).toBe("United Arab Emirates");
  });

  it("returns null for unknown or empty countries", () => {
    expect(getRegionsForCountry("Atlantis")).toBeNull();
    expect(getRegionsForCountry("")).toBeNull();
    expect(getRegionsForCountry(undefined)).toBeNull();
  });

  it("lists Lagos and the FCT for Nigeria", () => {
    const ng = getRegionsForCountry("Nigeria")!;
    expect(ng.regions).toContain("Lagos");
    expect(ng.regions).toContain("Federal Capital Territory (Abuja)");
    expect(ng.regions).not.toContain(NATIONWIDE);
  });
});

describe("audience answers in readiness validation", () => {
  const issuesFor = (answers: Record<string, unknown>) =>
    validateAuditReadiness("deep", answers).filter((i) => ["age_range", "gender", "location"].includes(i.question_key));

  it("accepts picked values", () => {
    expect(issuesFor({ age_range: "28-55", gender: "leans_women", location: ["Lagos", "Ogun"] })).toEqual([]);
    expect(issuesFor({ age_range: "40+", location: [NATIONWIDE] })).toEqual([]);
  });

  it("still accepts a comma-separated location typed before the picker existed", () => {
    expect(issuesFor({ location: "Lagos, Abuja" })).toEqual([]);
  });

  it("accepts every gender option", () => {
    for (const o of GENDER_SKEW_OPTIONS) expect(issuesFor({ gender: o.value })).toEqual([]);
  });

  it("rejects malformed values", () => {
    expect(issuesFor({ age_range: "old" }).map((i) => i.question_key)).toEqual(["age_range"]);
    expect(issuesFor({ age_range: "55-28" })).toHaveLength(1);
    expect(issuesFor({ gender: "whatever" })).toHaveLength(1);
    expect(issuesFor({ location: 42 })).toHaveLength(1);
    expect(issuesFor({ location: [1, 2] })).toHaveLength(1);
    expect(issuesFor({ location: Array.from({ length: 61 }, (_, i) => `R${i}`) })).toHaveLength(1);
  });

  it("treats all three as optional", () => {
    expect(issuesFor({})).toEqual([]);
  });
});

describe("brandAudienceSchema (brand profile form)", () => {
  it("accepts picked values and a full Nigerian state list for location", () => {
    const allStates = getRegionsForCountry("Nigeria")!.regions.join(", ");
    const parsed = brandAudienceSchema.safeParse({ age_range: "25-45", gender: "even", location: allStates });
    expect(parsed.success).toBe(true);
  });

  it("accepts blanks", () => {
    expect(brandAudienceSchema.safeParse({ age_range: "", gender: "", location: "" }).success).toBe(true);
  });

  it("rejects bad age ranges and genders", () => {
    expect(brandAudienceSchema.safeParse({ age_range: "abc" }).success).toBe(false);
    expect(brandAudienceSchema.safeParse({ gender: "other text" }).success).toBe(false);
  });
});

describe("describeDemographic (AI prompt text)", () => {
  it("maps stored keys to labels, joins lists, passes legacy text through", () => {
    const labels = Object.fromEntries(GENDER_SKEW_OPTIONS.map((o) => [o.value, o.label]));
    expect(describeDemographic("mostly_women", labels)).toBe("Mostly women");
    expect(describeDemographic("mostly women and some men", labels)).toBe("mostly women and some men");
    expect(describeDemographic(["Lagos", "Ogun"])).toBe("Lagos, Ogun");
    expect(describeDemographic("28-55")).toBe("28-55");
  });

  it("returns null when nothing was answered", () => {
    expect(describeDemographic(null)).toBeNull();
    expect(describeDemographic("")).toBeNull();
    expect(describeDemographic([])).toBeNull();
  });
});
