"use client";

import { FormEvent, useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import { NavShell } from "@/components/NavShell";
import { apiDelete, apiGet, apiPatch, apiPost, getToken } from "@/lib/api";

type Department = {
  id: string;
  organization_id: string;
  name: string;
  created_at: string;
  updated_at: string;
};

type ListResponse = { items: Department[] };
type GetResponse = { department: Department };

export default function DepartmentsPage() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const orgId = params.id;

  const [items, setItems] = useState<Department[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [showForm, setShowForm] = useState(false);
  const [name, setName] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);

  useEffect(() => {
    if (!getToken()) {
      router.push("/");
      return;
    }
    if (!orgId) return;
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [orgId]);

  async function load() {
    setError(null);
    try {
      const data = await apiGet<ListResponse>(
        `/organizations/${orgId}/departments`
      );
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
      await apiPost(`/organizations/${orgId}/departments`, { name });
      setName("");
      setShowForm(false);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to create");
    } finally {
      setSubmitting(false);
    }
  }

  async function onRename(d: Department) {
    const next = window.prompt("New department name:", d.name);
    if (!next || next.trim() === d.name) return;
    setError(null);
    try {
      await apiPatch(`/organizations/${orgId}/departments/${d.id}`, {
        name: next,
      });
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to rename");
    }
  }

  async function onDelete(d: Department) {
    const reassign = window.prompt(
      `Delete "${d.name}"?\n\nType the UUID of a department to reassign employees to, or leave empty to detach them all:`,
      ""
    );
    if (reassign === null) return; // cancelled

    const url =
      reassign.trim().length > 0
        ? `/organizations/${orgId}/departments/${d.id}?reassign_to=${encodeURIComponent(reassign.trim())}`
        : `/organizations/${orgId}/departments/${d.id}`;

    setBusyId(d.id);
    setError(null);
    try {
      await apiDelete(url);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to delete");
    } finally {
      setBusyId(null);
    }
  }

  return (
    <NavShell>
      <div className="mx-auto max-w-3xl">
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-2xl font-semibold">Departments</h1>
            <p className="mt-1 text-sm text-[color:var(--muted)]">
              Group employees by team. Used to filter reports and routing rules.
            </p>
          </div>
          <button
            onClick={() => setShowForm((s) => !s)}
            className="rounded-md bg-[color:var(--accent)] px-3 py-1.5 text-sm font-medium text-white"
          >
            {showForm ? "Cancel" : "New department"}
          </button>
        </div>

        {showForm && (
          <form
            onSubmit={onCreate}
            className="mt-4 space-y-3 rounded-xl border border-[color:var(--border)] bg-[color:var(--card)] p-4"
          >
            <Field label="Name">
              <input
                value={name}
                onChange={(e) => setName(e.target.value)}
                required
                className="w-full rounded-md border border-[color:var(--border)] bg-transparent px-3 py-2"
              />
            </Field>
            {error && <p className="text-sm text-red-400">{error}</p>}
            <button
              type="submit"
              disabled={submitting}
              className="rounded-md bg-[color:var(--accent)] px-3 py-1.5 text-sm font-medium text-white disabled:opacity-50"
            >
              {submitting ? "Creating..." : "Create"}
            </button>
          </form>
        )}

        {error && !showForm && (
          <p className="mt-4 text-sm text-red-400">{error}</p>
        )}

        {items === null && (
          <p className="mt-6 text-sm text-[color:var(--muted)]">Loading...</p>
        )}
        {items && items.length === 0 && (
          <p className="mt-6 text-sm text-[color:var(--muted)]">
            No departments yet.
          </p>
        )}
        {items && items.length > 0 && (
          <ul className="mt-6 divide-y divide-[color:var(--border)] rounded-xl border border-[color:var(--border)] bg-[color:var(--card)]">
            {items.map((d) => (
              <li
                key={d.id}
                className="flex items-center justify-between px-4 py-3"
              >
                <div>
                  <p className="font-medium">{d.name}</p>
                  <p className="text-xs text-[color:var(--muted)]">
                    {new Date(d.created_at).toLocaleDateString()}
                  </p>
                </div>
                <div className="flex items-center gap-2 text-xs">
                  <button
                    onClick={() => onRename(d)}
                    className="rounded border border-[color:var(--border)] px-2 py-1 hover:border-[color:var(--accent)]"
                  >
                    Rename
                  </button>
                  <button
                    onClick={() => onDelete(d)}
                    disabled={busyId === d.id}
                    className="rounded border border-red-700/50 px-2 py-1 text-red-300 hover:border-red-500 disabled:opacity-50"
                  >
                    Delete
                  </button>
                </div>
              </li>
            ))}
          </ul>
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
