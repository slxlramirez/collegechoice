import "server-only";
import { timingSafeEqual } from "node:crypto";

function same(a: string, b: string): boolean {
  return a.length === b.length && timingSafeEqual(Buffer.from(a), Buffer.from(b));
}

/** Constant-time check of a secret from the env; false when the env var isn't set. */
export function secretMatches(given: string | null | undefined, envName: "INTAKE_TOKEN" | "INTERNAL_TOKEN"): boolean {
  const expected = process.env[envName] ?? "";
  return expected.length >= 24 && !!given && same(given, expected);
}

/**
 * /api/internal/* is for scripts run on the server itself (deploy/intake.sh): nginx refuses the
 * path from outside, requests must not have come through nginx (nginx always sets X-Real-IP; Next
 * adds X-Forwarded-For to every request itself, so that one proves nothing), and they need
 * INTERNAL_TOKEN as a bearer token.
 */
export function internalAllowed(req: Request): boolean {
  if (req.headers.get("x-real-ip")) return false;
  const auth = req.headers.get("authorization") ?? "";
  return secretMatches(auth.startsWith("Bearer ") ? auth.slice(7) : null, "INTERNAL_TOKEN");
}
