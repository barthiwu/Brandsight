// Liveness endpoint for the hosting platform's health check (Render's
// `healthCheckPath`, see render.yaml). Deliberately does no database,
// Supabase, or OpenAI call: it only answers "is this Node process up and
// serving requests", so a Supabase or OpenAI outage can never make the
// platform think the app itself is down and restart or roll back a
// healthy deploy. Excluded from the auth proxy's matcher (src/proxy.ts)
// for the same reason.
export const dynamic = "force-dynamic";

export function GET() {
  return Response.json({ status: "ok" });
}
