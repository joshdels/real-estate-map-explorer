"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowLeft,
  Buildings,
  CircleNotch,
  Envelope,
  Eye,
  EyeSlash,
  MapTrifold,
  ShieldCheck,
  UsersThree,
} from "@phosphor-icons/react";
import { BrandMark } from "@/components/layout/brand-mark";
import { brand } from "@/lib/brand";
import { loginWithEmail, sessionFromDjangoUser } from "@/lib/django-auth";
import { setSession } from "@/lib/session";

export function LoginCard() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const submittedEmail = email.trim();
    const submittedPassword = password;
    if (!submittedEmail || !submittedPassword) {
      setError("Enter your email and password.");
      return;
    }
    setError(null);
    setSubmitting(true);
    try {
      const user = await loginWithEmail(submittedEmail, submittedPassword);
      setSession(sessionFromDjangoUser(user));
      router.replace("/");
      router.refresh();
    } catch (loginError) {
      setError(loginError instanceof Error ? loginError.message : "Sign in failed.");
      setSubmitting(false);
    }
  };

  return (
    <div className="login-split">
      <aside className="login-aside" aria-hidden="true">
        <div className="login-aside-overlay" />
        <div className="login-aside-copy">
          <div className="login-brand-lockup">
            <BrandMark className="login-brand-mark" />
            <h2>{brand.name}</h2>
          </div>
          <p>{brand.positioning}</p>
          <ul className="login-aside-points">
            <li><MapTrifold /> Compare lots on the map</li>
            <li><Buildings /> List and group your land</li>
            <li><UsersThree /> Reach buyers across the Philippines</li>
          </ul>
        </div>
      </aside>

      <div className="login-panel">
        <Link className="login-back" href="/">
          <ArrowLeft aria-hidden="true" /> Back to homepage
        </Link>
        <div className="login-card">
          <div className="login-card-head">
            <div className="login-brand-lockup login-brand-lockup-panel">
              <BrandMark className="login-card-mark" />
              <p className="login-product-name">{brand.name}</p>
            </div>
            <h1>Welcome back</h1>
          </div>

          <form className="login-form" onSubmit={submit} noValidate>
            <label className="login-field">
              <span>Email address</span>
              <span className="login-input">
                <Envelope aria-hidden="true" />
                <input
                  type="email"
                  name="email"
                  autoComplete="email"
                  inputMode="email"
                  placeholder="you@example.com"
                  value={email}
                  onChange={(event) => setEmail(event.target.value)}
                />
              </span>
            </label>

            <label className="login-field">
              <span>Password</span>
              <span className="login-input">
                <ShieldCheck aria-hidden="true" />
                <input
                  type={showPassword ? "text" : "password"}
                  name="password"
                  autoComplete="current-password"
                  placeholder="Enter your password"
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
                />
                <button
                  className="login-password-toggle"
                  type="button"
                  aria-label={showPassword ? "Hide password" : "Show password"}
                  aria-pressed={showPassword}
                  onClick={() => setShowPassword((visible) => !visible)}
                >
                  {showPassword ? <EyeSlash aria-hidden="true" /> : <Eye aria-hidden="true" />}
                </button>
              </span>
            </label>

            {error && <p className="login-error" role="alert">{error}</p>}

            <button type="submit" className="ui-button login-submit" disabled={submitting}>
              {submitting && <CircleNotch className="login-submit-spinner" aria-hidden="true" />}
              {submitting ? "Signing in..." : "Sign in"}
            </button>
          </form>

          <div className="login-card-footer">
            <p className="login-alt">
              New to Smart Property Solutions? <Link href="/become-a-provider">Become a provider</Link>
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
