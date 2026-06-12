"use client";

import { useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import { NavShell } from "@/components/NavShell";
import { MapPinPicker } from "@/components/MapPinPicker";
import { apiDelete, apiGet, apiPost, getToken } from "@/lib/api";

type WorkSite = {
  id: string;
  organization_id: string;
  name: string;
  address: string | null;
  center_lat: number;
  center_lng: number;
  radius_m: number;
  status: string;
  created_at: string;
};

type ListResponse = { items: WorkSite[] };
type CreateResponse = { work_site: WorkSite };
type GetResponse = { work_site: WorkSite };

export default function WorkSitesPage() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const orgId = params.id;

  const [items, setItems] = useState<WorkSite[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [showForm, setShowForm] = useState(false);
  const [name, setName] = useState("");
  const [address, setAddress] = useState("");
  const [centerLat, setCenterLat] = useState("0");
  const [centerLng, setCenterLng] = useState("0");
  const [radiusM, setRadiusM] = useState("100");
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!getToken()) {
      router.push("/");
      return;
    }
    if (!orgId) return;
    load();
  }, [orgId, router]);

  async function load() {
    try {
      const data = await apiGet<ListResponse>(`/organizations/${orgId}/work-sites`);
      setItems(data.items);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load");
    }
  }

  async function onCreate(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setSubmitting(true);
    setError(null);
    try {
      await apiPost<CreateResponse>(`/organizations/${orgId}/work-sites`, {
        name,
        address: address || null,
        center_lat: parseFloat(centerLat),
        center_lng: parseFloat(centerLng),
        radius_m: parseInt(radiusM, 10),
      });
      setName("");
      setAddress("");
      setShowForm(false);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to create");
    } finally {
      setSubmitting(false);
    }
  }

  function onMapChange(next: { lat: number; lng: number }) {
    setCenterLat(next.lat.toFixed(6));
    setCenterLng(next.lng.toFixed(6));
  }

  async function onDelete(site: WorkSite) {
    if (!confirm(`Delete "${site.name}"? (soft delete; marks it inactive)`)) return;
    try {
      await apiDelete(`/organizations/${orgId}/work-sites/${site.id}`);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to delete");
    }
  }

  return (
    <NavShell>
      <div className="mx-auto max-w-4xl">
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-2xl font-semibold">Work sites</h1>
            <p className="mt-1 text-sm text-[color:var(--muted)]">
              Geofence locations employees clock in from.
            </p>
          </div>
          <button
            onClick={() => setShowForm((s) => !s)}
            className="rounded-md bg-[color:var(--accent)] px-3 py-1.5 text-sm font-medium text-white"
          >
            {showForm ? "Cancel" : "New work site"}
          </button>
        </div>

        {showForm && (
          <form
            onSubmit={onCreate}
            className="mt-4 space-y-3 rounded-xl border border-[color:var(--border)] bg-[color:var(--card)] p-4"
          >
            <div className="grid grid-cols-2 gap-3">
              <Field label="Name">
                <input
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  required
                  className="w-full rounded-md border border-[color:var(--border)] bg-transparent px-3 py-2"
                />
              </Field>
              <Field label="Address (optional)">
                <input
                  value={address}
                  onChange={(e) => setAddress(e.target.value)}
                  className="w-full rounded-md border border-[color:var(--border)] bg-transparent px-3 py-2"
                />
              </Field>
              <Field label="Center latitude">
                <input
                  type="number"
                  step="any"
                  min={-90}
                  max={90}
                  value={centerLat}
                  onChange={(e) => setCenterLat(e.target.value)}
                  required
                  className="w-full rounded-md border border-[color:var(--border)] bg-transparent px-3 py-2"
                />
              </Field>
              <Field label="Center longitude">
                <input
                  type="number"
                  step="any"
                  min={-180}
                  max={180}
                  value={centerLng}
                  onChange={(e) => setCenterLng(e.target.value)}
                  required
                  className="w-full rounded-md border border-[color:var(--border)] bg-transparent px-3 py-2"
                />
              </Field>
              <Field label="Radius (meters)">
                <input
                  type="number"
                  min={1}
                  value={radiusM}
                  onChange={(e) => setRadiusM(e.target.value)}
                  required
                  className="w-full rounded-md border border-[color:var(--border)] bg-transparent px-3 py-2"
                />
              </Field>
            </div>
            <MapPinPicker
              center={{
                lat: parseFloat(centerLat) || 0,
                lng: parseFloat(centerLng) || 0,
              }}
              radiusM={parseInt(radiusM, 10) || 100}
              onChange={onMapChange}
            />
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

        {items === null && <p className="mt-6 text-sm text-[color:var(--muted)]">Loading...</p>}
        {items && items.length === 0 && (
          <p className="mt-6 text-sm text-[color:var(--muted)]">No work sites yet.</p>
        )}
        {items && items.length > 0 && (
          <ul className="mt-6 divide-y divide-[color:var(--border)] rounded-xl border border-[color:var(--border)] bg-[color:var(--card)]">
            {items.map((site) => (
              <li key={site.id} className="flex items-center justify-between px-4 py-3">
                <div>
                  <p className="font-medium">
                    {site.name}{" "}
                    <span
                      className={
                        site.status === "active"
                          ? "ml-2 rounded bg-emerald-900/40 px-1.5 py-0.5 text-xs text-emerald-300"
                          : "ml-2 rounded bg-zinc-700/50 px-1.5 py-0.5 text-xs text-zinc-300"
                      }
                    >
                      {site.status}
                    </span>
                  </p>
                  <p className="text-xs text-[color:var(--muted)]">
                    {site.center_lat.toFixed(5)}, {site.center_lng.toFixed(5)} - r={site.radius_m}m
                    {site.address ? ` - ${site.address}` : ""}
                  </p>
                </div>
                <div className="flex items-center gap-3">
                  <a
                    href={`https://www.google.com/maps?q=${site.center_lat},${site.center_lng}`}
                    target="_blank"
                    rel="noreferrer"
                    className="text-xs text-[color:var(--accent)]"
                  >
                    Open in Maps
                  </a>
                  {site.status === "active" && (
                    <button
                      onClick={() => onDelete(site)}
                      className="text-xs text-red-400 hover:underline"
                    >
                      Delete
                    </button>
                  )}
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
