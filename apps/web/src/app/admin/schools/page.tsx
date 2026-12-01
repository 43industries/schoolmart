"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { SCHOOL_TYPES } from "@schoolmart/shared";
import { useAuth, getPrimaryRole, getDashboardPath } from "@/lib/auth-context";
import { adminApi, ApiError } from "@/lib/api";
import { getStaffNav } from "@/lib/admin-nav";
import { PortalLayout } from "@/components/layout/portal-layout";
import { Card, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input, Select } from "@/components/ui/input";

interface SchoolRecord {
  id: string;
  name: string;
  slug: string;
  type: string;
  county: string;
  town: string;
  status: string;
  boardingSupported?: boolean;
  _count: { students: number };
}

type SchoolStatusAction = "ACTIVE" | "SUSPENDED" | "PENDING";

function statusClass(status: string) {
  if (status === "ACTIVE") return "bg-green-100 text-green-700";
  if (status === "PENDING") return "bg-amber-100 text-amber-700";
  return "bg-red-100 text-red-700";
}

function slugify(name: string) {
  return name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 80);
}

export default function AdminSchoolsPage() {
  const { user, loading } = useAuth();
  const router = useRouter();
  const staff = getStaffNav(user);
  const [schools, setSchools] = useState<SchoolRecord[]>([]);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [busyId, setBusyId] = useState<string | null>(null);
  const [showCreate, setShowCreate] = useState(false);
  const [form, setForm] = useState({
    name: "",
    slug: "",
    type: "PRIVATE_SECONDARY",
    county: "",
    town: "",
    addressLine: "",
    boardingSupported: false,
    collectionPinRequired: true,
  });

  useEffect(() => {
    if (!loading && !user) router.push("/login");
    if (user && !user.roles.some((r) => r.role === "SUPER_ADMIN")) {
      router.push(getDashboardPath(getPrimaryRole(user)));
    }
  }, [user, loading, router]);

  const load = useCallback(async () => {
    const res = await adminApi.schools();
    setSchools(res.schools as SchoolRecord[]);
  }, []);

  useEffect(() => {
    if (!user) return;
    load().catch(() => {});
  }, [user, load]);

  const setStatus = async (id: string, status: SchoolStatusAction) => {
    setBusyId(id);
    setError("");
    setMessage("");
    try {
      await adminApi.updateSchool(id, { status });
      setMessage(`School marked ${status.toLowerCase()}`);
      await load();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Update failed");
    } finally {
      setBusyId(null);
    }
  };

  const createSchool = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusyId("create");
    setError("");
    setMessage("");
    try {
      await adminApi.createSchool({
        ...form,
        slug: form.slug.trim() || slugify(form.name),
        addressLine: form.addressLine.trim() || undefined,
      });
      setShowCreate(false);
      setForm({
        name: "",
        slug: "",
        type: "PRIVATE_SECONDARY",
        county: "",
        town: "",
        addressLine: "",
        boardingSupported: false,
        collectionPinRequired: true,
      });
      setMessage("School created as PENDING — activate when ready");
      await load();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Could not create school");
    } finally {
      setBusyId(null);
    }
  };

  if (loading || !user) return null;

  const pending = schools.filter((s) => s.status === "PENDING").length;

  return (
    <PortalLayout title={staff.title} navItems={staff.items}>
      <div className="mb-6 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h2 className="text-2xl font-bold text-brand-ink">Schools</h2>
          <p className="text-brand-muted">
            {schools.length} schools · {pending} awaiting activation. Only ACTIVE schools appear in public listings.
          </p>
        </div>
        <Button variant="secondary" onClick={() => setShowCreate((v) => !v)}>
          {showCreate ? "Cancel" : "Add school"}
        </Button>
      </div>

      {error && <div className="mb-4 rounded-xl bg-red-50 px-4 py-3 text-sm text-red-700">{error}</div>}
      {message && <div className="mb-4 rounded-xl bg-green-50 px-4 py-3 text-sm text-green-700">{message}</div>}

      {showCreate && (
        <Card className="mb-6">
          <CardHeader>
            <CardTitle>Register school</CardTitle>
            <CardDescription>New schools start as PENDING until you activate them.</CardDescription>
          </CardHeader>
          <form onSubmit={createSchool} className="space-y-3">
            <Input
              label="School name"
              required
              value={form.name}
              onChange={(e) => {
                const name = e.target.value;
                setForm((prev) => ({
                  ...prev,
                  name,
                  slug: prev.slug && prev.slug !== slugify(prev.name) ? prev.slug : slugify(name),
                }));
              }}
            />
            <Input
              label="Slug"
              required
              value={form.slug}
              onChange={(e) => setForm({ ...form, slug: e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, "") })}
            />
            <Select
              label="Type"
              value={form.type}
              onChange={(e) => setForm({ ...form, type: e.target.value })}
              options={SCHOOL_TYPES.map((t) => ({ value: t, label: t.replace(/_/g, " ") }))}
            />
            <div className="grid gap-3 sm:grid-cols-2">
              <Input
                label="County"
                required
                value={form.county}
                onChange={(e) => setForm({ ...form, county: e.target.value })}
              />
              <Input
                label="Town"
                required
                value={form.town}
                onChange={(e) => setForm({ ...form, town: e.target.value })}
              />
            </div>
            <Input
              label="Address (optional)"
              value={form.addressLine}
              onChange={(e) => setForm({ ...form, addressLine: e.target.value })}
            />
            <label className="flex items-center gap-2 text-sm text-brand-ink">
              <input
                type="checkbox"
                checked={form.boardingSupported}
                onChange={(e) => setForm({ ...form, boardingSupported: e.target.checked })}
              />
              Boarding supported
            </label>
            <label className="flex items-center gap-2 text-sm text-brand-ink">
              <input
                type="checkbox"
                checked={form.collectionPinRequired}
                onChange={(e) => setForm({ ...form, collectionPinRequired: e.target.checked })}
              />
              Collection PIN required
            </label>
            <Button type="submit" disabled={busyId === "create"}>
              {busyId === "create" ? "Creating…" : "Create school"}
            </Button>
          </form>
        </Card>
      )}

      <div className="space-y-4">
        {schools.map((school) => (
          <Card key={school.id} className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <p className="font-semibold text-brand-ink">{school.name}</p>
                <span className={`rounded-full px-2 py-0.5 text-xs font-medium ${statusClass(school.status)}`}>
                  {school.status}
                </span>
              </div>
              <p className="text-sm text-brand-muted">
                {school.town}, {school.county} · {school.type.replace(/_/g, " ")} · {school.slug}
              </p>
              <p className="text-sm text-brand-muted">{school._count.students} students</p>
            </div>
            <div className="flex flex-wrap gap-2">
              {school.status !== "ACTIVE" && (
                <Button disabled={busyId === school.id} onClick={() => setStatus(school.id, "ACTIVE")}>
                  Activate
                </Button>
              )}
              {school.status === "PENDING" && (
                <Button
                  variant="secondary"
                  disabled={busyId === school.id}
                  onClick={() => setStatus(school.id, "SUSPENDED")}
                >
                  Reject / suspend
                </Button>
              )}
              {school.status === "ACTIVE" && (
                <Button
                  variant="secondary"
                  disabled={busyId === school.id}
                  onClick={() => setStatus(school.id, "SUSPENDED")}
                >
                  Suspend
                </Button>
              )}
              {school.status === "SUSPENDED" && (
                <Button
                  variant="secondary"
                  disabled={busyId === school.id}
                  onClick={() => setStatus(school.id, "PENDING")}
                >
                  Back to pending
                </Button>
              )}
            </div>
          </Card>
        ))}
        {schools.length === 0 && (
          <Card>
            <CardHeader>
              <CardTitle>No schools yet</CardTitle>
              <CardDescription>Add the first school to start parent linking and catalog approval.</CardDescription>
            </CardHeader>
          </Card>
        )}
      </div>
    </PortalLayout>
  );
}
