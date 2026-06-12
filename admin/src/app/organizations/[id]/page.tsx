"use client";

import { useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import { NavShell } from "@/components/NavShell";
import { apiGet, apiPatch, getToken } from "@/lib/api";

type Organization = {
  id: string;
  name: string;
  slug: string;
  timezone: string;
  status: string;
  logo_url: string | null;
  settings: unknown;
  created_at: string;
  updated_at: string;
};

type GetResponse = { organization: Organization };

export default function OrganizationDetailPage() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const [org, setOrg] = useState<Organization | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!getToken()) {
      router.push("/");
      return;
    }
    if (!params.id) return;
    apiGet<GetResponse>(`/organizations/${params.id}`)
      .then((data) => setOrg(data.organization))
      .catch((err) => setError(err instanceof Error ? err.message : "Failed to load"));
  }, [params.id, router]);

  async function onPatch() {
    if (!org) return;
    setSaving(true);
    setError(null);
    try {
      const data = await apiPatch<GetResponse>(`/organizations/${org.id}`, {
        timezone: org.timezone,
        name: org.name,
      });
      setOrg(data.organization);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to save");
    } finally {
      setSaving(false);
    }
  }

  return (
    <NavShell>
      <div className="mx-auto max-w-3xl">
        <h1 className="text-2xl font-semibold">Organization</h1>
        {!org && !error && (
          <p className="mt-4 text-sm text-[color:var(--muted)]">Loading...</p>
        )}
        {error && <p className="mt-4 text-sm text-red-400">{error}</p>}
        {org && (
          <div className="mt-4 space-y-4 rounded-xl border border-[color:var(--border)] bg-[color:var(--card)] p-4">
            <Field label="Name">
              <input
                value={org.name}
                onChange={(e) => setOrg({ ...org, name: e.target.value })}
                className="w-full rounded-md border border-[color:var(--border)] bg-transparent px-3 py-2"
              />
            </Field>
            <Field label="Slug">
              <input
                value={org.slug}
                disabled
                className="w-full rounded-md border border-[color:var(--border)] bg-transparent px-3 py-2 opacity-60"
              />
            </Field>
            <Field label="Timezone">
              <input
                value={org.timezone}
                onChange={(e) => setOrg({ ...org, timezone: e.target.value })}
                className="w-full rounded-md border border-[color:var(--border)] bg-transparent px-3 py-2"
              />
            </Field>
            <Field label="Status">
              <input
                value={org.status}
                disabled
                className="w-full rounded-md border border-[color:var(--border)] bg-transparent px-3 py-2 opacity-60"
              />
            </Field>
            <Field label="ID">
              <code className="block break-all text-xs text-[color:var(--muted)]">{org.id}</code>
            </Field>
            <div className="flex items-center gap-3 pt-2">
              <button
                onClick={onPatch}
                disabled={saving}
                className="rounded-md bg-[color:var(--accent)] px-3 py-1.5 text-sm font-medium text-white disabled:opacity-50"
              >
                {saving ? "Saving..." : "Save changes"}
              </button>
              <a
                href={`/organizations/${org.id}/work-sites`}
                className="rounded-md border border-[color:var(--border)] px-3 py-1.5 text-sm hover:border-[color:var(--accent)]"
              >
                Manage work sites
              </a>
              <a
                href={`/organizations/${org.id}/employees`}
                className="rounded-md border border-[color:var(--border)] px-3 py-1.5 text-sm hover:border-[color:var(--accent)]"
              >
                Manage employees
              </a>
              <a
                href={`/organizations/${org.id}/departments`}
                className="rounded-md border border-[color:var(--border)] px-3 py-1.5 text-sm hover:border-[color:var(--accent)]"
              >
                Manage departments
              </a>
              <a
                href={`/organizations/${org.id}/reports/attendance`}
                className="rounded-md border border-[color:var(--border)] px-3 py-1.5 text-sm hover:border-[color:var(--accent)]"
              >
                Attendance report
              </a>
            </div>
          </div>
        )}
      </div>
    </NavShell>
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
