import type { SessionRole } from "@/lib/types";

/**
 * UI mirror of the role returned by the Django API after email login. It drives
 * what the interface shows; it is NOT authentication and never guards private
 * data. Django enforces every remote read and write server-side.
 */
export interface Session {
  role: SessionRole;
  name: string;
  /** Set for client sessions: the provider profile being managed. */
  providerId?: string;
}

const KEY = "spl-session";

export const ROLE_LABELS: Record<SessionRole, string> = {
  admin: "Administrator",
  employee: "Employee",
  client: "Client",
};

export type StaffAction =
  | "edit-listing"
  | "review-listing"
  | "resolve-report"
  | "moderate-review"
  | "assist-listing"
  | "suspend-listing"
  | "restore-listing"
  | "delete-listing"
  | "review-provider"
  | "view-activity";

const EMPLOYEE_ACTIONS: readonly StaffAction[] = [
  "review-listing",
  "resolve-report",
  "moderate-review",
  "assist-listing",
  "suspend-listing",
];

export function can(session: Session | null, action: StaffAction): boolean {
  if (!session) return false;
  if (session.role === "admin") return true;
  return session.role === "employee" && EMPLOYEE_ACTIONS.includes(action);
}

export function isStaff(session: Session | null): boolean {
  return session?.role === "admin" || session?.role === "employee";
}

export function getSession(): Session | null {
  try {
    const parsed = JSON.parse(sessionStorage.getItem(KEY) ?? "null") as Session | null;
    if (!parsed || !(parsed.role in ROLE_LABELS) || typeof parsed.name !== "string")
      return null;
    return parsed;
  } catch {
    return null;
  }
}

export function setSession(session: Session): void {
  try {
    sessionStorage.setItem(KEY, JSON.stringify(session));
  } catch {
    /* Session storage unavailable: the role lasts for this page only. */
  }
}

export function clearSession(): void {
  try {
    sessionStorage.removeItem(KEY);
  } catch {
    /* Nothing to clear. */
  }
}
