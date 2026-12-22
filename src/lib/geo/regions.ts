/**
 * First-level regions (states, provinces, counties, ...) for the countries
 * BrandSight's users most often operate in. Used by the audience step so
 * "Customer location" is picked, not typed. Countries not listed here fall
 * back to free-text entry (see RegionsField).
 */

export interface CountryRegions {
  /** Canonical country name. */
  country: string;
  /** What this country calls its regions, e.g. "states", "provinces". */
  noun: string;
  regions: string[];
}

/** Stored value meaning "customers across the whole country". */
export const NATIONWIDE = "Nationwide";

const COUNTRIES: CountryRegions[] = [
  {
    country: "Nigeria",
    noun: "states",
    regions: [
      "Abia", "Adamawa", "Akwa Ibom", "Anambra", "Bauchi", "Bayelsa", "Benue", "Borno", "Cross River", "Delta",
      "Ebonyi", "Edo", "Ekiti", "Enugu", "Federal Capital Territory (Abuja)", "Gombe", "Imo", "Jigawa", "Kaduna",
      "Kano", "Katsina", "Kebbi", "Kogi", "Kwara", "Lagos", "Nasarawa", "Niger", "Ogun", "Ondo", "Osun", "Oyo",
      "Plateau", "Rivers", "Sokoto", "Taraba", "Yobe", "Zamfara",
    ],
  },
  {
    country: "United States",
    noun: "states",
    regions: [
      "Alabama", "Alaska", "Arizona", "Arkansas", "California", "Colorado", "Connecticut", "Delaware",
      "District of Columbia", "Florida", "Georgia", "Hawaii", "Idaho", "Illinois", "Indiana", "Iowa", "Kansas",
      "Kentucky", "Louisiana", "Maine", "Maryland", "Massachusetts", "Michigan", "Minnesota", "Mississippi",
      "Missouri", "Montana", "Nebraska", "Nevada", "New Hampshire", "New Jersey", "New Mexico", "New York",
      "North Carolina", "North Dakota", "Ohio", "Oklahoma", "Oregon", "Pennsylvania", "Rhode Island",
      "South Carolina", "South Dakota", "Tennessee", "Texas", "Utah", "Vermont", "Virginia", "Washington",
      "West Virginia", "Wisconsin", "Wyoming",
    ],
  },
  { country: "United Kingdom", noun: "nations", regions: ["England", "Northern Ireland", "Scotland", "Wales"] },
  {
    country: "Ghana",
    noun: "regions",
    regions: [
      "Ahafo", "Ashanti", "Bono", "Bono East", "Central", "Eastern", "Greater Accra", "North East", "Northern",
      "Oti", "Savannah", "Upper East", "Upper West", "Volta", "Western", "Western North",
    ],
  },
  {
    country: "Kenya",
    noun: "counties",
    regions: [
      "Baringo", "Bomet", "Bungoma", "Busia", "Elgeyo-Marakwet", "Embu", "Garissa", "Homa Bay", "Isiolo", "Kajiado",
      "Kakamega", "Kericho", "Kiambu", "Kilifi", "Kirinyaga", "Kisii", "Kisumu", "Kitui", "Kwale", "Laikipia",
      "Lamu", "Machakos", "Makueni", "Mandera", "Marsabit", "Meru", "Migori", "Mombasa", "Murang'a", "Nairobi",
      "Nakuru", "Nandi", "Narok", "Nyamira", "Nyandarua", "Nyeri", "Samburu", "Siaya", "Taita-Taveta", "Tana River",
      "Tharaka-Nithi", "Trans Nzoia", "Turkana", "Uasin Gishu", "Vihiga", "Wajir", "West Pokot",
    ],
  },
  {
    country: "South Africa",
    noun: "provinces",
    regions: [
      "Eastern Cape", "Free State", "Gauteng", "KwaZulu-Natal", "Limpopo", "Mpumalanga", "North West",
      "Northern Cape", "Western Cape",
    ],
  },
  {
    country: "Canada",
    noun: "provinces and territories",
    regions: [
      "Alberta", "British Columbia", "Manitoba", "New Brunswick", "Newfoundland and Labrador", "Northwest Territories",
      "Nova Scotia", "Nunavut", "Ontario", "Prince Edward Island", "Quebec", "Saskatchewan", "Yukon",
    ],
  },
  {
    country: "Australia",
    noun: "states and territories",
    regions: [
      "Australian Capital Territory", "New South Wales", "Northern Territory", "Queensland", "South Australia",
      "Tasmania", "Victoria", "Western Australia",
    ],
  },
  {
    country: "India",
    noun: "states and territories",
    regions: [
      "Andaman and Nicobar Islands", "Andhra Pradesh", "Arunachal Pradesh", "Assam", "Bihar", "Chandigarh",
      "Chhattisgarh", "Dadra and Nagar Haveli and Daman and Diu", "Delhi", "Goa", "Gujarat", "Haryana",
      "Himachal Pradesh", "Jammu and Kashmir", "Jharkhand", "Karnataka", "Kerala", "Ladakh", "Lakshadweep",
      "Madhya Pradesh", "Maharashtra", "Manipur", "Meghalaya", "Mizoram", "Nagaland", "Odisha", "Puducherry",
      "Punjab", "Rajasthan", "Sikkim", "Tamil Nadu", "Telangana", "Tripura", "Uttar Pradesh", "Uttarakhand",
      "West Bengal",
    ],
  },
  {
    country: "United Arab Emirates",
    noun: "emirates",
    regions: ["Abu Dhabi", "Ajman", "Dubai", "Fujairah", "Ras Al Khaimah", "Sharjah", "Umm Al Quwain"],
  },
  {
    country: "Germany",
    noun: "states",
    regions: [
      "Baden-Württemberg", "Bavaria", "Berlin", "Brandenburg", "Bremen", "Hamburg", "Hesse", "Lower Saxony",
      "Mecklenburg-Vorpommern", "North Rhine-Westphalia", "Rhineland-Palatinate", "Saarland", "Saxony",
      "Saxony-Anhalt", "Schleswig-Holstein", "Thuringia",
    ],
  },
];

// Informal ways people type a country, normalised (see normalizeCountry).
const ALIASES: Record<string, string> = {
  ng: "nigeria",
  "federal republic of nigeria": "nigeria",
  us: "united states",
  usa: "united states",
  america: "united states",
  "united states of america": "united states",
  uk: "united kingdom",
  "great britain": "united kingdom",
  britain: "united kingdom",
  gh: "ghana",
  ke: "kenya",
  za: "south africa",
  ca: "canada",
  au: "australia",
  in: "india",
  uae: "united arab emirates",
  de: "germany",
};

function normalizeCountry(input: string): string {
  const cleaned = input
    .toLowerCase()
    .replace(/\./g, "") // "U.K." -> "uk"
    .replace(/[^a-z\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  return ALIASES[cleaned] ?? cleaned;
}

/** Region list for a free-text country, or null when we don't have one. */
export function getRegionsForCountry(country: unknown): CountryRegions | null {
  if (typeof country !== "string" || country.trim() === "") return null;
  const key = normalizeCountry(country);
  return COUNTRIES.find((c) => c.country.toLowerCase() === key) ?? null;
}

export const SUPPORTED_COUNTRIES: readonly CountryRegions[] = COUNTRIES;
