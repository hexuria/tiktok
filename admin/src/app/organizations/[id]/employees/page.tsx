"use client";

import { FormEvent, useEffect, useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { NavShell } from "@/components/NavShell";
import { apiDelete, apiGet, apiPatch, apiPost, getToken } from "@/lib/api";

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
  created_at: string;
};

type Department = {
  id: string;
  organization_id: string;
  name: string;
  created_at: string;
  updated_at: string;
};

type ListResponse = { items: Employee[] };
type DeptListResponse = { items: Department[] };
type GetResponse = { employee: Employee };

export default function EmployeesPage() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const orgId = params.id;

  const [items, setItems] = useState<Employee[] | null>(null);
  const [departments, setDepartments] = useState<Department[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [showForm, setShowForm] = useState(false);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<string>("");

  const [displayName, setDisplayName] = useState("");
  const [employeeNumber, setEmployeeNumber] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [submitting, setSubmitting] = useState(false);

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
      const params = new URLSearchParams();
      if (search) params.set("search", search);
      if (statusFilter) params.set("status", statusFilter);
      params.set("limit", "100");
      const [empResp, deptResp] = await Promise.all([
        apiGet<ListResponse>(`/organizations/${orgId}/employees?${params}`),
        apiGet<DeptListResponse>(`/organizations/${orgId}/departments`),
      ]);
      setItems(empResp.items);
      setDepartments(deptResp.items);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load");
    }
  }

  async function onCreate(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setSubmitting(true);
    setError(null);
    try {
      await apiPost(`/organizations/${orgId}/employees`, {
        display_name: displayName,
        employee_number: employeeNumber || null,
        email: email || null,
        phone: phone || null,
        status: "active",
      });
      setDisplayName("");
      setEmployeeNumber("");
      setEmail("");
      setPhone("");
      setShowForm(false);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to create");
    } finally {
      setSubmitting(false);
    }
  }

  async function onSetStatus(emp: Employee, status: string) {
    setError(null);
    try {
      await apiPatch(`/organizations/${orgId}/employees/${emp.id}`, { status });
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to update");
    }
  }

  async function onDelete(emp: Employee) {
    if (!confirm(`Terminate "${emp.display_name}"? Their attendance history will be kept.`)) return;
    setError(null);
    try {
      await apiDelete(`/organizations/${orgId}/employees/${emp.id}`);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to delete");
    }
  }

  return (
    <NavShell>
      <div className="mx-auto max-w-5xl">
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-2xl font-semibold">Employees</h1>
            <p className="mt-1 text-sm text-[color:var(--muted)]">
              People in this organization who can clock in.
            </p>
          </div>
          <button
            onClick={() => setShowForm((s) => !s)}
            className="rounded-md bg-[color:var(--accent)] px-3 py-1.5 text-sm font-medium text-white"
          >
            {showForm ? "Cancel" : "New employee"}
          </button>
        </div>

        <div className="mt-4 flex flex-wrap gap-2">
          <input
            placeholder="Search by name, number, or email"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            onBlur={() => load()}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                load();
              }
            }}
            className="w-72 rounded-md border border-[color:var(--border)] bg-transparent px-3 py-1.5 text-sm"
          />
          <select
            value={statusFilter}
            onChange={(e) => {
              setStatusFilter(e.target.value);
              setTimeout(() => load(), 0);
            }}
            className="rounded-md border border-[color:var(--border)] bg-transparent px-3 py-1.5 text-sm"
          >
            <option value="">All statuses</option>
            <option value="active">Active</option>
            <option value="inactive">Inactive</option>
            <option value="terminated">Terminated</option>
          </select>
        </div>

        {showForm && (
          <form
            onSubmit={onCreate}
            className="mt-4 space-y-3 rounded-xl border border-[color:var(--border)] bg-[color:var(--card)] p-4"
          >
            <div className="grid grid-cols-2 gap-3">
              <Field label="Display name">
                <input
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  required
                  className="w-full rounded-md border border-[color:var(--border)] bg-transparent px-3 py-2"
                />
              </Field>
              <Field label="Employee number">
                <input
                  value={employeeNumber}
                  onChange={(e) => setEmployeeNumber(e.target.value)}
                  placeholder="optional"
                  className="w-full rounded-md border border-[color:var(--border)] bg-transparent px-3 py-2"
                />
              </Field>
              <Field label="Email">
                <input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="w-full rounded-md border border-[color:var(--border)] bg-transparent px-3 py-2"
                />
              </Field>
              <Field label="Phone">
                <input
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  className="w-full rounded-md border border-[color:var(--border)] bg-transparent px-3 py-2"
                />
              </Field>
            </div>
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

        {error && !showForm && <p className="mt-4 text-sm text-red-400">{error}</p>}

        {items === null && <p className="mt-6 text-sm text-[color:var(--muted)]">Loading...</p>}
        {items && items.length === 0 && (
          <p className="mt-6 text-sm text-[color:var(--muted)]">No employees yet.</p>
        )}
        {items && items.length > 0 && (
          <ul className="mt-6 divide-y divide-[color:var(--border)] rounded-xl border border-[color:var(--border)] bg-[color:var(--card)]">
            {items.map((e) => (
              <li key={e.id} className="flex items-center justify-between px-4 py-3">
                <div>
                  <p className="font-medium">
                    {e.display_name}{" "}
                    <span
                      className={
                        e.status === "active"
                          ? "ml-2 rounded bg-emerald-900/40 px-1.5 py-0.5 text-xs text-emerald-300"
                          : e.status === "inactive"
                          ? "ml-2 rounded bg-amber-900/40 px-1.5 py-0.5 text-xs text-amber-300"
                          : "ml-2 rounded bg-zinc-700/50 px-1.5 py-0.5 text-xs text-zinc-300"
                      }
                    >
                      {e.status}
                    </span>
                  </p>
                  <p className="text-xs text-[color:var(--muted)]">
                    {e.department_id
                      ? `dept: ${
                          departments.find((d) => d.id === e.department_id)
                            ?.name ?? e.department_id.slice(0, 8)
                        }`
                      : "no department"}
                    {e.employee_number ? ` - ${e.employee_number}` : ""}
                    {e.email ? ` - ${e.email}` : ""}
                    {e.phone ? ` - ${e.phone}` : ""}
                    {e.user_id ? " - linked" : " - not linked"}
                  </p>
                </div>
                <div className="flex items-center gap-2 text-xs">
                  {e.status !== "active" && (
                    <button
                      onClick={() => onSetStatus(e, "active")}
                      className="rounded border border-emerald-700/50 px-2 py-1 text-emerald-300 hover:border-emerald-500"
                    >
                      Activate
                    </button>
                  )}
                  {e.status === "active" && (
                    <button
                      onClick={() => onSetStatus(e, "inactive")}
                      className="rounded border border-amber-700/50 px-2 py-1 text-amber-300 hover:border-amber-500"
                    >
                      Deactivate
                    </button>
                  )}
                  {e.status !== "terminated" && (
                    <button
                      onClick={() => onDelete(e)}
                      className="rounded border border-red-700/50 px-2 py-1 text-red-300 hover:border-red-500"
                    >
                      Terminate
                    </button>
                  )}
                  <Link
                    href={`/organizations/${orgId}/employees/${e.id}`}
                    className="rounded border border-[color:var(--border)] px-2 py-1 text-[color:var(--text)] hover:border-[color:var(--accent)]"
                  >
                    View
                  </Link>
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
