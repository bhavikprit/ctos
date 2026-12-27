import { useSyncExternalStore } from "react";
import { browserStorage } from "@/lib/browserStorage";
import { useAuthStore } from "@/stores";

/**
 * Decides whether the pages talk to a CTOS server or to the sample data that
 * runs inside the browser (src/lib/demo).
 *
 *   NEXT_PUBLIC_DEMO_MODE=true    always sample data
 *   NEXT_PUBLIC_DEMO_MODE=false   always the server
 *   not set                       sample data only when the server address is
 *                                 "localhost" and cannot be the visitor's own:
 *                                 on a public site, or when nothing answers there
 *
 * With a real server address the pages never fall back to sample data, so a
 * server that is down shows up as an error and not as made-up transfers.
 */

export const API_BASE_URL = process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000/api/v1";
export const DEMO_TOKEN_PREFIX = "demo-token-";

const SETTING = process.env.NEXT_PUBLIC_DEMO_MODE;

function isLocalHost(hostname: string): boolean {
  return ["localhost", "127.0.0.1", "[::1]"].includes(hostname) || hostname.endsWith(".localhost");
}

function serverIsLocal(): boolean {
  try {
    return isLocalHost(new URL(API_BASE_URL).hostname);
  } catch {
    return false; // An address like "/api/v1" is a server on this same site.
  }
}

let nothingAnswered = false;

export function isDemoMode(): boolean {
  if (typeof window === "undefined" || SETTING === "false") return false;
  if (SETTING === "true") return true;
  if (!serverIsLocal()) return false;
  return (
    nothingAnswered ||
    !isLocalHost(window.location.hostname) ||
    (browserStorage.get("ctos_token") ?? "").startsWith(DEMO_TOKEN_PREFIX)
  );
}

/** Called when nothing answers at sign-in. Returns whether sample data takes over. */
export function fallBackToSampleData(): boolean {
  nothingAnswered = true;
  return isDemoMode();
}

/** The same answer for components. False while rendering on the server. */
export function useDemoMode(): boolean {
  return useSyncExternalStore(useAuthStore.subscribe, isDemoMode, () => false);
}
