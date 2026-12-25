/** Upper-cases the first letter, so a title the model wrote in lowercase still reads as a title. */
export function capitalizeFirst(text: string): string {
  const trimmed = text.trim();
  return trimmed ? trimmed[0].toUpperCase() + trimmed.slice(1) : trimmed;
}

/** "25 Dec 2026": the same date style as the app, never the server's US default (12/25/2026). */
export function formatReportDate(value: string | Date): string {
  return new Date(value).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "Africa/Lagos" });
}
