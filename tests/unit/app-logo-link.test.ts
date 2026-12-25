import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";

// Inside the app the logo is "home" = the dashboard. It used to point at "/",
// the public landing page, which made a signed-in user look logged out.
describe("app header logo", () => {
  const source = readFileSync(join(process.cwd(), "src/components/dashboard/AppShell.tsx"), "utf8");

  it("links to the dashboard, as a real link so it can be opened in a new tab", () => {
    expect(source).toMatch(/<Link href="\/dashboard" className=\{?[`"]inline-flex items-center gap-2\.5[^>]*>\s*<BrandMark/);
  });

  it("does not link the logo to the public landing page", () => {
    expect(source).not.toMatch(/<Link href="\/" className=\{?[`"]inline-flex items-center gap-2\.5[^>]*>\s*<BrandMark/);
  });
});
