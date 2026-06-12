"use client";

import { useState } from "react";
import { useParams, useRouter } from "next/navigation";

type InviteDetails = {
  organization_id: string;
  organization_name: string;
  employee_id: string;
  employee_name: string;
  email: string | null;
  phone: string | null;
  expires_at: string;
  accepted: boolean;
  revoked: boolean;
};

export default function InvitePage() {
  const params = useParams<{ token: string }>();
  const router = useRouter();
  const token = params.token;

  const [details, setDetails] = useState<InviteDetails | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [fullName, setFullName] = useState("");
  const [password, setPassword] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [success, setSuccess] = useState(false);

  async function loadDetails() {
    setLoading(true);
    setError(null);
    try {
      const resp = await fetch(
        `${process.env.NEXT_PUBLIC_API_BASE}/invites/${token}`
      );
      if (!resp.ok) {
        const body = (await resp.json()) as { error?: { message: string } };
        throw new Error(body.error?.message ?? `HTTP ${resp.status}`);
      }
      const data = (await resp.json()) as InviteDetails;
      setDetails(data);
      if (data.email) setEmail(data.email);
      if (data.phone) setPhone(data.phone);
      if (data.employee_name) setFullName(data.employee_name);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load invite");
    } finally {
      setLoading(false);
    }
  }

  if (loading && !details && !error) {
    // initial load
    if (typeof window !== "undefined" && !details) {
      // Run on first render only
      setTimeout(loadDetails, 0);
    }
  }

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    setError(null);
    try {
      const resp = await fetch(
        `${process.env.NEXT_PUBLIC_API_BASE}/invites/${token}/accept`,
        {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({
            email: email || undefined,
            phone: phone || undefined,
            password,
            full_name: fullName,
          }),
        }
      );
      if (!resp.ok) {
        const body = (await resp.json()) as { error?: { message: string } };
        throw new Error(body.error?.message ?? `HTTP ${resp.status}`);
      }
      setSuccess(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to register");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="mx-auto flex min-h-screen max-w-md flex-col items-center justify-center p-4">
      <div className="w-full rounded-2xl border border-[color:var(--border)] bg-[color:var(--card)] p-6">
        <h1 className="text-xl font-semibold">TikTok Attendance</h1>
        <p className="mt-1 text-sm text-[color:var(--muted)]">
          Accept your invite to start tracking attendance.
        </p>

        {error && (
          <p className="mt-4 rounded-md border border-red-700/40 bg-red-900/20 p-3 text-sm text-red-200">
            {error}
          </p>
        )}

        {loading && <p className="mt-6 text-sm text-[color:var(--muted)]">Loading...</p>}

        {details && !success && (
          <div className="mt-4 space-y-3 text-sm">
            <p>
              <span className="text-[color:var(--muted)]">Organization: </span>
              <span className="font-medium">{details.organization_name}</span>
            </p>
            <p>
              <span className="text-[color:var(--muted)]">Employee: </span>
              <span className="font-medium">{details.employee_name}</span>
            </p>
            {details.accepted && (
              <p className="rounded-md border border-amber-700/40 bg-amber-900/20 p-3 text-amber-200">
                This invite has already been accepted.
              </p>
            )}
            {details.revoked && (
              <p className="rounded-md border border-red-700/40 bg-red-900/20 p-3 text-red-200">
                This invite has been revoked.
              </p>
            )}
            {!details.accepted && !details.revoked && (
              <form onSubmit={onSubmit} className="space-y-3">
                <Field label="Full name">
                  <input
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    required
                    className="w-full rounded-md border border-[color:var(--border)] bg-transparent px-3 py-2"
                  />
                </Field>
                <Field label="Email">
                  <input
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    className="w-full rounded-md border border-[color:var(--border)] bg-transparent px-3 py-2"
                    placeholder="you@example.com"
                  />
                </Field>
                <Field label="Phone">
                  <input
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    className="w-full rounded-md border border-[color:var(--border)] bg-transparent px-3 py-2"
                    placeholder="+1 555 123 4567"
                  />
                </Field>
                <p className="text-xs text-[color:var(--muted)]">
                  Provide at least one of email or phone.
                </p>
                <Field label="Password">
                  <input
                    type="password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    required
                    minLength={8}
                    className="w-full rounded-md border border-[color:var(--border)] bg-transparent px-3 py-2"
                    placeholder="At least 8 characters"
                  />
                </Field>
                <button
                  type="submit"
                  disabled={submitting}
                  className="w-full rounded-md bg-[color:var(--accent)] px-3 py-2.5 text-sm font-semibold text-white disabled:opacity-50"
                >
                  {submitting ? "Creating account..." : "Create account"}
                </button>
              </form>
            )}
          </div>
        )}

        {success && (
          <div className="mt-4 rounded-md border border-emerald-700/40 bg-emerald-900/20 p-4 text-sm text-emerald-200">
            <p className="font-semibold">Account created</p>
            <p className="mt-1">
              Your account is linked to {details?.employee_name ?? "the employee record"} at{" "}
              {details?.organization_name ?? "the organization"}. You can now open the
              mobile app and sign in with the email or phone you just used.
            </p>
            <button
              onClick={() => router.push("/")}
              className="mt-3 rounded-md border border-[color:var(--border)] px-3 py-1.5 text-xs hover:border-[color:var(--accent)]"
            >
              Go to admin
            </button>
          </div>
        )}
      </div>
    </div>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="block text-sm">
      <span className="block text-[color:var(--muted)]">{label}</span>
      <div className="mt-1">{children}</div>
    </label>
  );
}
