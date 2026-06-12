"use client";

import { useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import { NavShell } from "@/components/NavShell";
import { apiGet, getToken } from "@/lib/api";

type EmployeeDay = {
  employee_id: string;
  display_name: string;
  department: string | null;
  date: string;
  first_clock_in: string | null;
  last_clock_out: string | null;
  worked_seconds: number;
  break_seconds: number;
  event_count: number;
  verdict: "ok" | "needs_review" | "rejected" | "absent";
};

type Totals = {
  employees: number;
  days: number;
  total_worked_seconds: number;
  total_review_count: number;
  total_rejected_count: number;
};

type ReportResponse = {
  org_id: string;
  from: string;
  to: string;
  totals: Totals;
  rows: EmployeeDay[];
};

const VERDICT_COLOR: Record<string, string> = {
  ok: "text-emerald-300",
  needs_review: "text-amber-300",
  rejected: "text-red-300",
  absent: "text-[color:var(--muted)]",
};

function formatSeconds(s: number): string {
  if (s === 0) return "0h";
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  return `${h}h ${m.toString().padStart(2, "0")}m`;
}

function formatTime(iso: string | null): string {
  if (!iso) return "-";
  const d = new Date(iso);
  return d.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
}

function formatDate(iso: string): string {
  const d = new Date(iso + "T00:00:00");
  return d.toLocaleDateString([], { weekday: "short", month: "short", day: "numeric" });
}

function defaultTo(): string {
  const d = new Date();
  return d.toISOString().slice(0, 10);
}

function defaultFrom(): string {
  const d = new Date();
  d.setDate(d.getDate() - 6);
  return d.toISOString().slice(0, 10);
}

export default function ReportsPage() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const orgId = params.id;

  const [from, setFrom] = useState<string>(defaultFrom());
  const [to, setTo] = useState<string>(defaultTo());
  const [data, setData] = useState<ReportResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!getToken()) {
      router.push("/");
      return;
    }
    if (!orgId) return;
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [orgId, from, to]);

  async function load() {
    setLoading(true);
    setError(null);
    try {
      const d = await apiGet<ReportResponse>(
        `/organizations/${orgId}/reports/attendance?from=${from}&to=${to}`
      );
      setData(d);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load");
    } finally {
      setLoading(false);
    }
  }

  function exportCsv() {
    const url = `${process.env.NEXT_PUBLIC_API_BASE}/organizations/${orgId}/reports/attendance?from=${from}&to=${to}&format=csv`;
    window.open(url, "_blank");
  }

  // Aggregate by date for a quick view
  const byDate = new Map<string, { present: number; absent: number; review: number }>();
  if (data) {
    for (const r of data.rows) {
      const cur = byDate.get(r.date) ?? { present: 0, absent: 0, review: 0 };
      if (r.verdict === "ok") cur.present += 1;
      else if (r.verdict === "absent") cur.absent += 1;
      else if (r.verdict === "needs_review" || r.verdict === "rejected") cur.review += 1;
      byDate.set(r.date, cur);
    }
  }

  return (
    <NavShell>
      <div className="mx-auto max-w-6xl">
        <h1 className="text-2xl font-semibold">Attendance report</h1>
        <p className="mt-1 text-sm text-[color:var(--muted)]">
          Daily worked hours, risk verdicts, and per-employee breakdowns.
        </p>

        <div className="mt-4 flex flex-wrap items-end gap-3">
          <Field label="From">
            <input
              type="date"
              value={from}
              onChange={(e) => setFrom(e.target.value)}
              className="rounded-md border border-[color:var(--border)] bg-transparent px-3 py-1.5 text-sm"
            />
          </Field>
          <Field label="To">
            <input
              type="date"
              value={to}
              onChange={(e) => setTo(e.target.value)}
              className="rounded-md border border-[color:var(--border)] bg-transparent px-3 py-1.5 text-sm"
            />
          </Field>
          <button
            onClick={exportCsv}
            className="rounded-md border border-[color:var(--border)] bg-[color:var(--card)] px-3 py-1.5 text-sm hover:border-[color:var(--accent)]"
          >
            Export CSV
          </button>
        </div>

        {error && <p className="mt-4 text-sm text-red-400">{error}</p>}

        {data && (
          <div className="mt-6 space-y-6">
            {/* Totals */}
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              <Stat label="Employees" value={String(data.totals.employees)} />
              <Stat label="Days" value={String(data.totals.days)} />
              <Stat
                label="Total worked"
                value={formatSeconds(data.totals.total_worked_seconds)}
              />
              <Stat
                label="Needs review"
                value={String(data.totals.total_review_count)}
                color="text-amber-300"
              />
            </div>

            {/* Daily summary */}
            <div>
              <h2 className="mb-2 text-sm font-semibold uppercase text-[color:var(--muted)]">
                Daily summary
              </h2>
              <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
                {Array.from(byDate.entries())
                  .sort(([a], [b]) => a.localeCompare(b))
                  .map(([date, s]) => (
                    <div
                      key={date}
                      className="rounded-lg border border-[color:var(--border)] bg-[color:var(--card)] p-3"
                    >
                      <p className="text-sm font-medium">{formatDate(date)}</p>
                      <p className="mt-1 text-xs text-[color:var(--muted)]">
                        <span className="text-emerald-300">{s.present} present</span>
                        {" / "}
                        <span>{s.absent} absent</span>
                        {s.review > 0 && (
                          <>
                            {" / "}
                            <span className="text-amber-300">{s.review} review</span>
                          </>
                        )}
                      </p>
                    </div>
                  ))}
              </div>
            </div>

            {/* Per-row table */}
            <div>
              <h2 className="mb-2 text-sm font-semibold uppercase text-[color:var(--muted)]">
                Per-day details
              </h2>
              <div className="overflow-x-auto rounded-xl border border-[color:var(--border)] bg-[color:var(--card)]">
                <table className="w-full text-sm">
                  <thead className="border-b border-[color:var(--border)] text-left text-xs uppercase text-[color:var(--muted)]">
                    <tr>
                      <th className="px-3 py-2">Employee</th>
                      <th className="px-3 py-2">Department</th>
                      <th className="px-3 py-2">Date</th>
                      <th className="px-3 py-2">In</th>
                      <th className="px-3 py-2">Out</th>
                      <th className="px-3 py-2">Worked</th>
                      <th className="px-3 py-2">Verdict</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[color:var(--border)]">
                    {data.rows.map((r) => (
                      <tr key={`${r.employee_id}-${r.date}`}>
                        <td className="px-3 py-2">{r.display_name}</td>
                        <td className="px-3 py-2 text-[color:var(--muted)]">
                          {r.department ?? "-"}
                        </td>
                        <td className="px-3 py-2 text-[color:var(--muted)]">
                          {formatDate(r.date)}
                        </td>
                        <td className="px-3 py-2">{formatTime(r.first_clock_in)}</td>
                        <td className="px-3 py-2">{formatTime(r.last_clock_out)}</td>
                        <td className="px-3 py-2">
                          {formatSeconds(r.worked_seconds)}
                        </td>
                        <td className={`px-3 py-2 text-xs font-medium ${VERDICT_COLOR[r.verdict]}`}>
                          {r.verdict.replace("_", " ")}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}

        {loading && !data && (
          <p className="mt-6 text-sm text-[color:var(--muted)]">Loading...</p>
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

function Stat({ label, value, color }: { label: string; value: string; color?: string }) {
  return (
    <div className="rounded-xl border border-[color:var(--border)] bg-[color:var(--card)] p-3">
      <p className="text-xs uppercase text-[color:var(--muted)]">{label}</p>
      <p className={`mt-1 text-2xl font-semibold ${color ?? ""}`}>{value}</p>
    </div>
  );
}
