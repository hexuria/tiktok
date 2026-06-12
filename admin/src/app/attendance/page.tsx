"use client";

import { useEffect, useState } from "react";
import { NavShell } from "@/components/NavShell";
import { apiGet, apiPatch, getToken } from "@/lib/api";

type AttendanceEvent = {
  id: string;
  organization_id: string;
  employee_id: string;
  event_type: string;
  captured_at: string;
  submitted_at: string;
  location_lat: number | null;
  location_lng: number | null;
  accuracy_m: number | null;
  selfie_bucket: string;
  selfie_object_key: string;
  device_id: string;
  ip_address: string | null;
  ip_country: string | null;
  ip_city: string | null;
  vpn_risk_score: number;
  mock_location_risk_score: number;
  device_integrity_risk_score: number;
  overall_risk_score: number;
  risk_flags: string[];
  requires_review: boolean;
  review_status: string;
  review_note: string | null;
};

type ListResponse = { items: AttendanceEvent[] };

const API_BASE = process.env.NEXT_PUBLIC_API_BASE ?? "http://localhost:3000/api/v1";

export default function AttendancePage() {
  const [items, setItems] = useState<AttendanceEvent[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [filter, setFilter] = useState<"all" | "review" | "rejected">("review");
  const [busyId, setBusyId] = useState<string | null>(null);

  useEffect(() => {
    if (!getToken()) {
      window.location.href = "/";
      return;
    }
    load();
  }, [filter]);

  async function load() {
    setError(null);
    try {
      const params = new URLSearchParams();
      if (filter === "review") {
        params.set("requires_review", "true");
      }
      params.set("limit", "100");
      const data = await apiGet<ListResponse>(`/attendance/events?${params}`);
      setItems(data.items);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load");
    }
  }

  async function review(event: AttendanceEvent, status: "approved" | "rejected" | "voided") {
    const note = window.prompt(`Review note for ${status}?`) ?? "";
    setBusyId(event.id);
    setError(null);
    try {
      await apiPatch(`/attendance/events/${event.id}/review`, {
        review_status: status,
        review_note: note || null,
      });
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to review");
    } finally {
      setBusyId(null);
    }
  }

  return (
    <NavShell>
      <div className="mx-auto max-w-5xl">
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-2xl font-semibold">Attendance</h1>
            <p className="mt-1 text-sm text-[color:var(--muted)]">
              Review clock-in / clock-out events flagged for risk.
            </p>
          </div>
          <div className="flex items-center gap-2 text-sm">
            <FilterPill active={filter === "all"} onClick={() => setFilter("all")} label="All" />
            <FilterPill active={filter === "review"} onClick={() => setFilter("review")} label="Needs review" />
            <FilterPill active={filter === "rejected"} onClick={() => setFilter("rejected")} label="Rejected" />
          </div>
        </div>

        {error && <p className="mt-4 text-sm text-red-400">{error}</p>}

        {items === null && <p className="mt-6 text-sm text-[color:var(--muted)]">Loading...</p>}
        {items && items.length === 0 && (
          <p className="mt-6 text-sm text-[color:var(--muted)]">No events match this filter.</p>
        )}
        {items && items.length > 0 && (
          <ul className="mt-6 space-y-3">
            {items.map((e) => (
              <EventCard
                key={e.id}
                event={e}
                busy={busyId === e.id}
                onApprove={() => review(e, "approved")}
                onReject={() => review(e, "rejected")}
                onVoid={() => review(e, "voided")}
              />
            ))}
          </ul>
        )}
      </div>
    </NavShell>
  );
}

function FilterPill({ active, onClick, label }: { active: boolean; onClick: () => void; label: string }) {
  return (
    <button
      onClick={onClick}
      className={
        active
          ? "rounded-full bg-[color:var(--accent)] px-3 py-1 text-white"
          : "rounded-full border border-[color:var(--border)] px-3 py-1 text-[color:var(--muted)] hover:text-[color:var(--text)]"
      }
    >
      {label}
    </button>
  );
}

function EventCard({
  event,
  busy,
  onApprove,
  onReject,
  onVoid,
}: {
  event: AttendanceEvent;
  busy: boolean;
  onApprove: () => void;
  onReject: () => void;
  onVoid: () => void;
}) {
  const riskColor =
    event.overall_risk_score >= 75
      ? "text-red-400"
      : event.overall_risk_score >= 40
      ? "text-amber-300"
      : "text-emerald-300";
  const selfieUrl = `${API_BASE}/photos/local/${encodeURI(event.selfie_object_key)}`;
  const mapsUrl =
    event.location_lat != null && event.location_lng != null
      ? `https://www.google.com/maps?q=${event.location_lat},${event.location_lng}`
      : null;

  return (
    <li className="rounded-xl border border-[color:var(--border)] bg-[color:var(--card)] p-4">
      <div className="grid grid-cols-1 gap-4 md:grid-cols-[120px_1fr]">
        <div>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={selfieUrl}
            alt="selfie"
            className="h-32 w-32 rounded-md object-cover"
            onError={(ev) => {
              (ev.currentTarget as HTMLImageElement).style.display = "none";
            }}
          />
        </div>
        <div className="space-y-2 text-sm">
          <div className="flex flex-wrap items-center gap-2">
            <span className="rounded bg-zinc-700/50 px-2 py-0.5 text-xs font-medium">
              {event.event_type}
            </span>
            <span className={`font-mono text-xs ${riskColor}`}>
              risk {event.overall_risk_score}
            </span>
            {event.requires_review && (
              <span className="rounded bg-amber-900/40 px-2 py-0.5 text-xs text-amber-300">
                needs review
              </span>
            )}
            <span className="text-xs text-[color:var(--muted)]">
              {new Date(event.captured_at).toLocaleString()}
            </span>
          </div>

          <div className="grid grid-cols-2 gap-x-4 gap-y-1 text-xs">
            <div>
              <span className="text-[color:var(--muted)]">device</span> {event.device_id}
            </div>
            <div>
              <span className="text-[color:var(--muted)]">ip</span> {event.ip_address ?? "-"} ({event.ip_city ?? "-"})
            </div>
            <div>
              <span className="text-[color:var(--muted)]">vpn</span> {event.vpn_risk_score}
            </div>
            <div>
              <span className="text-[color:var(--muted)]">mock</span> {event.mock_location_risk_score}
            </div>
            <div>
              <span className="text-[color:var(--muted)]">integrity</span> {event.device_integrity_risk_score}
            </div>
            <div>
              <span className="text-[color:var(--muted)]">gps acc</span> {event.accuracy_m ?? "-"} m
            </div>
          </div>

          {event.risk_flags.length > 0 && (
            <div className="flex flex-wrap gap-1">
              {event.risk_flags.map((f) => (
                <span key={f} className="rounded bg-red-900/30 px-2 py-0.5 text-xs text-red-300">
                  {f}
                </span>
              ))}
            </div>
          )}

          {event.review_note && (
            <p className="text-xs text-[color:var(--muted)]">note: {event.review_note}</p>
          )}

          <div className="flex flex-wrap items-center gap-2 pt-2">
            {mapsUrl && (
              <a
                href={mapsUrl}
                target="_blank"
                rel="noreferrer"
                className="rounded border border-[color:var(--border)] px-2 py-1 text-xs hover:border-[color:var(--accent)]"
              >
                View on map
              </a>
            )}
            <button
              onClick={onApprove}
              disabled={busy}
              className="rounded bg-emerald-700 px-2 py-1 text-xs text-white disabled:opacity-50"
            >
              Approve
            </button>
            <button
              onClick={onReject}
              disabled={busy}
              className="rounded bg-red-700 px-2 py-1 text-xs text-white disabled:opacity-50"
            >
              Reject
            </button>
            <button
              onClick={onVoid}
              disabled={busy}
              className="rounded border border-[color:var(--border)] px-2 py-1 text-xs disabled:opacity-50"
            >
              Void
            </button>
          </div>
        </div>
      </div>
    </li>
  );
}
