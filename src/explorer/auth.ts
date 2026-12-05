import { qs } from "@/explorer/dom";
import {
  getCurrentUser,
  logoutFromDjango,
  sessionFromDjangoUser,
  type DjangoUser,
} from "@/lib/django-auth";
import { isProductionMode } from "@/lib/runtime-mode";
import { can, clearSession, getSession } from "@/lib/session";

export class AuthController {
  private user: DjangoUser | null = null;

  async initialize(): Promise<void> {
    const signOut = qs<HTMLButtonElement>("#django-sign-out");
    signOut.addEventListener("click", () => void this.signOut());
    this.user = await getCurrentUser();
    this.render();
  }

  isAuthenticated(): boolean {
    return Boolean(this.user || getSession());
  }

  private async signOut(): Promise<void> {
    try {
      if (this.user) await logoutFromDjango();
      this.user = null;
      clearSession();
      this.render();
      qs("#auth-status").textContent = "You have been signed out.";
    } catch (error) {
      qs("#auth-status").textContent =
        error instanceof Error ? error.message : "Sign out failed.";
    }
  }

  private render(): void {
    const session = this.user ? sessionFromDjangoUser(this.user) : getSession();
    const signIn = qs<HTMLElement>("#django-sign-in");
    const signOut = qs<HTMLButtonElement>("#django-sign-out");
    signIn.hidden = Boolean(session);
    signOut.hidden = !session;
    const accountLink = qs<HTMLAnchorElement>("#map-auth-link");
    const providerCta = qs<HTMLAnchorElement>("#map-provider-cta");
    const menuAccountLink = qs<HTMLAnchorElement>("#map-menu-auth");
    const menuProviderLink = qs<HTMLAnchorElement>("#map-menu-provider");
    const newPropertyLink = qs<HTMLButtonElement>("#map-new-property");
    newPropertyLink.hidden = !can(session, "edit-listing");
    if (session) {
      const workspace = session.role === "client" ? "/dashboard" : "/staff";
      accountLink.textContent = session.name;
      accountLink.href = workspace;
      accountLink.setAttribute("aria-label", `Open workspace for ${session.name}`);
      menuAccountLink.textContent = session.name;
      menuAccountLink.href = workspace;
      providerCta.hidden = true;
      menuProviderLink.hidden = true;
    } else {
      accountLink.textContent = "Login";
      accountLink.href = "/login";
      accountLink.removeAttribute("aria-label");
      menuAccountLink.textContent = "Login";
      menuAccountLink.href = "/login";
      providerCta.hidden = false;
      menuProviderLink.hidden = false;
    }
    qs("#auth-status").textContent = session
      ? `Signed in as ${session.name}.`
      : isProductionMode
        ? "Sign in with your email and password."
        : "Sign in with your email and password, or use a local demo passcode.";
  }
}
