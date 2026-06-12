"use client";

import { FormEvent, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { NavShell } from "@/components/NavShell";
import { apiGet, apiPost, getToken } from "@/lib/api";

type Organization = {
  id: string;
  name: string;
  slug: string;
  timezone: string;
  status: string;
  created_at: string;
};

type ListResponse = { items: Organization[] };
type CreateResponse = { organization: Organization };

export default function OrganizationsPage() {
  const router = useRouter();
  const [items, setItems] = useState<Organization[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [showForm, setShowForm] = useState(false);
  const [name, setName] = useState("");
  const [slug, setSlug] = useState("");
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!getToken()) {
      router.push("/");
      return;
    }
    load();
  }, [router]);

  async function load() {
    try {
      const data = await apiGet<ListResponse>("/organizations");
      setItems(data.items);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load");
    }
  }

  async function onCreate(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setSubmitting(true);
    setError(null);
    try {
      await apiPost<CreateResponse>("/organizations", { name, slug });
      setName("");
      setSlug("");
      setShowForm(false);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to create");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <NavShell>
      <div className="mx-auto max-w-4xl">
        <div className="flex items-center justify-between">
          <h1 className="text-2xl font-semibold">Organizations</h1>
          <button
            onClick={() => setShowForm((s) => !s)}
            className="rounded-md bg-[color:var(--accent)] px-3 py-1.5 text-sm font-medium text-white"
          >
            {showForm ? "Cancel" : "New organization"}
          </button>
        </div>

        {showForm && (
          <form
            onSubmit={onCreate}
            className="mt-4 rounded-xl border border-[color:var(--border)] bg-[color:var(--card)] p-4"
          >
            <div className="grid grid-cols-2 gap-3">
              <label className="text-sm">
                <span className="block text-[color:var(--muted)]">Name</span>
                <input
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  required
                  className="mt-1 w-full rounded-md border border-[color:var(--border)] bg-transparent px-3 py-2"
                />
              </label>
              <label className="text-sm">
                <span className="block text-[color:var(--muted)]">Slug</span>
                <input
                  value={slug}
                  onChange={(e) => setSlug(e.target.value)}
                  required
                  pattern="[A-Za-z0-9_\-]+"
                  className="mt-1 w-full rounded-md border border-[color:var(--border)] bg-transparent px-3 py-2"
                />
              </label>
            </div>
            {error && <p className="mt-2 text-sm text-red-400">{error}</p>}
            <button
              type="submit"
              disabled={submitting}
              className="mt-3 rounded-md bg-[color:var(--accent)] px-3 py-1.5 text-sm font-medium text-white disabled:opacity-50"
            >
              {submitting ? "Creating..." : "Create"}
            </button>
          </form>
        )}

        {items === null && <p className="mt-6 text-sm text-[color:var(--muted)]">Loading...</p>}
        {items && items.length === 0 && (
          <p className="mt-6 text-sm text-[color:var(--muted)]">No organizations yet.</p>
        )}
        {items && items.length > 0 && (
          <ul className="mt-6 divide-y divide-[color:var(--border)] rounded-xl border border-[color:var(--border)] bg-[color:var(--card)]">
            {items.map((org) => (
              <li key={org.id} className="flex items-center justify-between px-4 py-3">
                <div>
                  <p className="font-medium">{org.name}</p>
                  <p className="text-xs text-[color:var(--muted)]">
                    {org.slug} - {org.timezone} - {org.status}
                  </p>
                </div>
                <Link
                  href={`/organizations/${org.id}`}
                  className="text-sm text-[color:var(--accent)]"
                >
                  View
                </Link>
              </li>
            ))}
          </ul>
        )}
      </div>
    </NavShell>
  );
}
