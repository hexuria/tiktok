"use client";

import { useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import { NavShell } from "@/components/NavShell";
import { apiDelete, apiGet, apiPatch, apiPost, getToken } from "@/lib/api";

type Invite = {
  id: string;
  organization_id: string;
  employee_id: string;
  email: string | null;
  phone: string | null;
  token: string;
  created_at: string;
  expires_at: string;
  accepted_at: string | null;
  revoked_at: string | null;
};

type Employee = {
  id: string;
  organization_id: string;
  user_id: string | null;
  department_id: string | null;
  employee_number: string | null;
  display_name: string;
  phone: string | null;
  email: string | null;
  status: string;
  metadata: unknown;
  created_at: string;
  updated_at: string;
};

type Department = {
  id: string;
  organization_id: string;
  name: string;
  created_at: string;
  updated_at: string;
};

type GetResponse = { employee: Employee };
type DeptListResponse = { items: Department[] };

export default function EmployeeDetailPage() {
  const params = useParams<{ id: string; empId: string }>();
  const router = useRouter();
  const orgId = params.id;
  const empId = params.empId;

  const [emp, setEmp] = useState<Employee | null>(null);
  const [departments, setDepartments] = useState<Department[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!getToken()) {
      router.push("/");
      return;
    }
    if (!orgId || !empId) return;
    Promise.all([
      apiGet<GetResponse>(`/organizations/${orgId}/employees/${empId}`),
      apiGet<DeptListResponse>(`/organizations/${orgId}/departments`),
    ])
      .then(([empResp, deptResp]) => {
        setEmp(empResp.employee);
        setDepartments(deptResp.items);
      })
      .catch((err) =>
        setError(err instanceof Error ? err.message : "Failed to load")
      );
  }, [orgId, empId, router]);

  async function onPatch(updates: Partial<Employee>) {
    if (!emp) return;
    setSaving(true);
    setError(null);
    try {
      const data = await apiPatch<GetResponse>(
        `/organizations/${orgId}/employees/${emp.id}`,
        updates
      );
      setEmp(data.employee);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to save");
    } finally {
      setSaving(false);
    }
  }

  return (
    <NavShell>
      <div className="mx-auto max-w-3xl">
        <h1 className="text-2xl font-semibold">Employee</h1>
        {!emp && !error && (
          <p className="mt-4 text-sm text-[color:var(--muted)]">Loading...</p>
        )}
        {error && <p className="mt-4 text-sm text-red-400">{error}</p>}
        {emp && (
          <div className="mt-4 space-y-4 rounded-xl border border-[color:var(--border)] bg-[color:var(--card)] p-4">
            <Field label="Display name">
              <input
                value={emp.display_name}
                onChange={(e) => setEmp({ ...emp, display_name: e.target.value })}
                onBlur={() => onPatch({ display_name: emp.display_name })}
                className="w-full rounded-md border border-[color:var(--border)] bg-transparent px-3 py-2"
              />
            </Field>
            <Field label="Employee number">
              <input
                value={emp.employee_number ?? ""}
                onChange={(e) =>
                  setEmp({ ...emp, employee_number: e.target.value || null })
                }
                onBlur={() => onPatch({ employee_number: emp.employee_number })}
                className="w-full rounded-md border border-[color:var(--border)] bg-transparent px-3 py-2"
              />
            </Field>
            <Field label="Department">
              <select
                value={emp.department_id ?? ""}
                onChange={(e) => {
                  const val = e.target.value || null;
                  setEmp({ ...emp, department_id: val });
                  onPatch({ department_id: val });
                }}
                className="w-full rounded-md border border-[color:var(--border)] bg-transparent px-3 py-2"
              >
                <option value="">- no department -</option>
                {departments.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.name}
                  </option>
                ))}
              </select>
              <a
                href={`/organizations/${orgId}/departments`}
                className="mt-1 inline-block text-xs text-[color:var(--accent)] hover:underline"
              >
                Manage departments
              </a>
            </Field>
            <Field label="Email">
              <input
                value={emp.email ?? ""}
                onChange={(e) => setEmp({ ...emp, email: e.target.value || null })}
                onBlur={() => onPatch({ email: emp.email })}
                className="w-full rounded-md border border-[color:var(--border)] bg-transparent px-3 py-2"
              />
            </Field>
            <Field label="Phone">
              <input
                value={emp.phone ?? ""}
                onChange={(e) => setEmp({ ...emp, phone: e.target.value || null })}
                onBlur={() => onPatch({ phone: emp.phone })}
                className="w-full rounded-md border border-[color:var(--border)] bg-transparent px-3 py-2"
              />
            </Field>
            <Field label="Status">
              <select
                value={emp.status}
                onChange={(e) => {
                  setEmp({ ...emp, status: e.target.value });
                  onPatch({ status: e.target.value });
                }}
                className="w-full rounded-md border border-[color:var(--border)] bg-transparent px-3 py-2"
              >
                <option value="active">active</option>
                <option value="inactive">inactive</option>
                <option value="terminated">terminated</option>
              </select>
            </Field>
            <Field label="Linked user">
              <code className="block break-all text-xs text-[color:var(--muted)]">
                {emp.user_id ?? "not linked to a user account"}
              </code>
            </Field>
            <InviteSection orgId={orgId} emp={emp} />
            <Field label="ID">
              <code className="block break-all text-xs text-[color:var(--muted)]">
                {emp.id}
              </code>
            </Field>
            {saving && <p className="text-xs text-[color:var(--muted)]">Saving...</p>}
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

function InviteSection({ orgId, emp }: { orgId: string; emp: Employee }) {
  const [invite, setInvite] = useState<Invite | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const linked = emp.user_id !== null;

  async function generate() {
    setBusy(true);
    setError(null);
    try {
      const data = await apiPost<{ invite: Invite }>(
        `/employees/${emp.id}/invites`,
        { expires_in_hours: 72 }
      );
      setInvite(data.invite);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to create invite");
    } finally {
      setBusy(false);
    }
  }

  async function revoke() {
    if (!invite) return;
    if (!confirm("Revoke this invite link?")) return;
    setBusy(true);
    setError(null);
    try {
      await apiDelete(`/employees/${emp.id}/invites/${invite.id}`);
      setInvite(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to revoke");
    } finally {
      setBusy(false);
    }
  }

  if (linked) {
    return (
      <div className="rounded-md border border-emerald-700/40 bg-emerald-900/10 p-3 text-sm text-emerald-200">
        Linked to user account. No invite needed.
      </div>
    );
  }

  const baseUrl =
    typeof window !== "undefined" ? window.location.origin : "";
  const inviteUrl = invite ? `${baseUrl}/invite/${invite.token}` : "";

  return (
    <div className="rounded-md border border-[color:var(--border)] bg-[color:var(--card)]/50 p-3 text-sm">
      <p className="font-medium">Account invite</p>
      <p className="mt-1 text-xs text-[color:var(--muted)]">
        Generate a one-time link the employee can use to register and link
        their account to this record.
      </p>
      {error && <p className="mt-2 text-xs text-red-400">{error}</p>}
      {!invite && (
        <button
          onClick={generate}
          disabled={busy}
          className="mt-2 rounded-md bg-[color:var(--accent)] px-3 py-1.5 text-xs font-medium text-white disabled:opacity-50"
        >
          {busy ? "Generating..." : "Generate invite link"}
        </button>
      )}
      {invite && (
        <div className="mt-2 space-y-2">
          <input
            readOnly
            value={inviteUrl}
            onFocus={(e) => e.currentTarget.select()}
            className="w-full rounded-md border border-[color:var(--border)] bg-transparent px-3 py-2 font-mono text-xs"
          />
          <p className="text-xs text-[color:var(--muted)]">
            Expires {new Date(invite.expires_at).toLocaleString()}
          </p>
          <div className="flex gap-2">
            <button
              onClick={() => navigator.clipboard?.writeText(inviteUrl)}
              className="rounded-md border border-[color:var(--border)] px-3 py-1.5 text-xs hover:border-[color:var(--accent)]"
            >
              Copy
            </button>
            <button
              onClick={revoke}
              disabled={busy}
              className="rounded-md border border-red-700/50 px-3 py-1.5 text-xs text-red-300 hover:border-red-500 disabled:opacity-50"
            >
              Revoke
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
