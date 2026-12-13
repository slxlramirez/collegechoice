import "server-only";

/**
 * One-click sign-in and fixture reset for local development.
 * Requires BOTH a non-production build and ENABLE_DEV_LOGIN=true, so a
 * production deploy can never expose it even if the env var leaks in.
 */
export function devLoginEnabled(): boolean {
  return process.env.NODE_ENV !== "production" && process.env.ENABLE_DEV_LOGIN === "true";
}
