import Link from "next/link";
import { Button } from "@/components/ui/Button";
import { isSignedIn } from "@/lib/auth/session";

/** The call-to-action button in the header of the simple public pages. */
export async function HeaderCta() {
  const signedIn = await isSignedIn();
  return (
    <Link href={signedIn ? "/dashboard" : "/signup"}>
      <Button size="sm">{signedIn ? "Go to dashboard" : "Start a Free Audit"}</Button>
    </Link>
  );
}
