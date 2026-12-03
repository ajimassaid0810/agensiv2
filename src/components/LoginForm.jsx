"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Eye, EyeOff, Loader2, Lock, Mail, Ship } from "lucide-react";

const REMEMBER_KEY = "cms_remember_email";

/**
 * Login card. Authentication is unchanged: POST /api/auth/login, then /partners.
 * "Remember me" only remembers the email address on this device (no change to the session).
 */
export default function LoginForm({ brand }) {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [remember, setRemember] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [showForgot, setShowForgot] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    try {
      const saved = window.localStorage.getItem(REMEMBER_KEY);
      if (saved) {
        setEmail(saved);
        setRemember(true);
      }
    } catch {
      /* storage unavailable */
    }
  }, []);

  async function handleSubmit(e) {
    e.preventDefault();
    setError("");
    setLoading(true);
    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, password })
      });

      if (!res.ok) {
        setError(
          res.status === 401 || res.status === 400
            ? "Invalid email address or password."
            : res.status === 403
              ? "Your account access is currently disabled. Please contact your system administrator."
              : "Sign in failed. Please try again."
        );
        return;
      }
      try {
        if (remember) window.localStorage.setItem(REMEMBER_KEY, email.trim());
        else window.localStorage.removeItem(REMEMBER_KEY);
      } catch {
        /* storage unavailable */
      }
      router.push("/partners");
      router.refresh();
    } catch {
      setError("Unable to connect to the server. Please try again.");
    } finally {
      setLoading(false);
    }
  }

  const inputClass =
    "w-full rounded-lg border border-slate-300 bg-white py-2.5 text-sm text-[#17243A] placeholder:text-slate-500 outline-none transition focus:border-bringas focus:ring-4 focus:ring-bringas/15";

  return (
    <div className="w-full max-w-[400px] rounded-2xl border border-slate-200/70 bg-white px-7 pb-6 pt-8 shadow-[0_20px_50px_-12px_rgba(7,63,35,0.35)] sm:px-8">
      {/* Brand */}
      <div className="flex flex-col items-center text-center">
        <img src={brand.logo} alt={`${brand.name} logo`} className="h-24 w-auto object-contain" />
        <h1 className="mt-3 text-[15px] font-bold uppercase tracking-wide text-[#17243A]">{brand.appName}</h1>
        <p className="mt-0.5 text-[11px] text-slate-500">Powered by {brand.name}</p>
      </div>

      <div className="my-5 h-px bg-slate-200" />

      <div className="mb-5 text-center">
        <h2 className="text-lg font-bold text-[#17243A]">Welcome Back</h2>
        <p className="mt-0.5 text-xs text-slate-500">Sign in to access your workspace</p>
      </div>

      {error && (
        <div role="alert" className="mb-4 rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-red-700">
          {error}
        </div>
      )}

      <form onSubmit={handleSubmit} className="space-y-3.5">
        <div className="relative">
          <label htmlFor="email" className="sr-only">
            Email Address
          </label>
          <Mail className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" />
          <input
            id="email"
            type="email"
            autoComplete="username"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="Email Address"
            className={`${inputClass} pl-10 pr-3`}
          />
        </div>

        <div className="relative">
          <label htmlFor="password" className="sr-only">
            Password
          </label>
          <Lock className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" />
          <input
            id="password"
            type={showPassword ? "text" : "password"}
            autoComplete="current-password"
            required
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="Password"
            className={`${inputClass} pl-10 pr-11`}
          />
          <button
            type="button"
            onClick={() => setShowPassword((v) => !v)}
            className="absolute right-3 top-1/2 -translate-y-1/2 rounded text-slate-500 hover:text-bringas focus:outline-none focus-visible:ring-2 focus-visible:ring-bringas/40"
            aria-label={showPassword ? "Hide password" : "Show password"}
          >
            {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
          </button>
        </div>

        <div className="flex items-center justify-between text-xs">
          <label className="flex cursor-pointer items-center gap-2 text-[#17243A]">
            <input
              type="checkbox"
              checked={remember}
              onChange={(e) => setRemember(e.target.checked)}
              className="h-3.5 w-3.5 rounded border-slate-300 accent-bringas"
            />
            Remember me
          </label>
          <button
            type="button"
            onClick={() => setShowForgot((v) => !v)}
            className="font-medium text-bringas hover:text-bringas-hover hover:underline"
            aria-expanded={showForgot}
          >
            Forgot password?
          </button>
        </div>

        {showForgot && (
          <p className="rounded-lg border border-bringas/20 bg-bringas-soft px-3 py-2 text-[11px] text-[#17243A]">
            To reset your password, please contact your system administrator.
          </p>
        )}

        <button
          type="submit"
          disabled={loading}
          className="flex w-full items-center justify-center gap-2 rounded-lg bg-bringas py-2.5 text-sm font-semibold text-white shadow-md shadow-bringas-darker/20 transition hover:bg-bringas-hover focus:outline-none focus-visible:ring-4 focus-visible:ring-bringas/30 disabled:cursor-not-allowed disabled:opacity-70"
        >
          {loading && <Loader2 className="h-4 w-4 animate-spin" />}
          {loading ? "Signing in..." : "Sign In"}
        </button>
      </form>

      <div aria-hidden="true" className="mt-6 flex justify-center text-slate-200">
        <Ship className="h-10 w-10" strokeWidth={1.25} />
      </div>
    </div>
  );
}
