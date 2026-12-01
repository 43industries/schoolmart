"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { useAuth, getPrimaryRole, getDashboardPath } from "@/lib/auth-context";
import { adminApi, ApiError, type Vendor } from "@/lib/api";
import { getStaffNav } from "@/lib/admin-nav";
import { PortalLayout } from "@/components/layout/portal-layout";
import { Card, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";

type VendorStatusAction = "APPROVED" | "REJECTED" | "SUSPENDED";

function statusClass(status: string) {
  if (status === "APPROVED") return "bg-green-100 text-green-700";
  if (status === "PENDING") return "bg-amber-100 text-amber-700";
  return "bg-red-100 text-red-700";
}

export default function AdminVendorsPage() {
  const { user, loading } = useAuth();
  const router = useRouter();
  const staff = getStaffNav(user);
  const [vendors, setVendors] = useState<Vendor[]>([]);
  const [error, setError] = useState("");
  const [busyId, setBusyId] = useState<string | null>(null);

  useEffect(() => {
    if (!loading && !user) router.push("/login");
    if (user && !user.roles.some((r) => r.role === "SUPER_ADMIN")) {
      router.push(getDashboardPath(getPrimaryRole(user)));
    }
  }, [user, loading, router]);

  const load = useCallback(async () => {
    const res = await adminApi.vendors();
    setVendors(res.vendors);
  }, []);

  useEffect(() => {
    if (!user) return;
    load().catch(() => {});
  }, [user, load]);

  const setStatus = async (id: string, status: VendorStatusAction) => {
    setBusyId(id);
    setError("");
    try {
      await adminApi.updateVendor(id, { status });
      await load();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Update failed");
    } finally {
      setBusyId(null);
    }
  };

  if (loading || !user) return null;

  const pending = vendors.filter((v) => v.status === "PENDING").length;

  return (
    <PortalLayout title={staff.title} navItems={staff.items}>
      <div className="mb-6">
        <h2 className="text-2xl font-bold text-brand-ink">Vendors</h2>
        <p className="text-brand-muted">
          {vendors.length} marketplace vendors · {pending} awaiting approval. Only approved vendors can list products.
        </p>
      </div>

      {error && <div className="mb-4 rounded-xl bg-red-50 px-4 py-3 text-sm text-red-700">{error}</div>}

      {vendors.length === 0 ? (
        <Card>
          <CardHeader>
            <CardTitle>No vendors yet</CardTitle>
            <CardDescription>Applications from /vendors/register appear here.</CardDescription>
          </CardHeader>
        </Card>
      ) : (
        <div className="space-y-3">
          {vendors.map((v) => (
            <Card key={v.id} className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <p className="font-semibold text-brand-ink">{v.name}</p>
                  <span className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${statusClass(v.status)}`}>
                    {v.status}
                  </span>
                </div>
                <p className="text-sm text-brand-muted">{v._count?.products ?? 0} products</p>
                {v.contactPersonName && (
                  <p className="text-sm text-brand-muted">
                    Contact: {v.contactPersonName} · {v.contactPersonPhone ?? v.contactPhone ?? "—"}
                  </p>
                )}
                <p className="text-sm text-brand-muted">
                  Business email: {v.contactEmail ?? "—"}
                  {v.websiteUrl ? (
                    <>
                      {" · "}
                      <a
                        href={v.websiteUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="font-medium text-brand-teal hover:underline"
                      >
                        Website
                      </a>
                    </>
                  ) : null}
                  {v.town ? ` · ${v.town}${v.county ? `, ${v.county}` : ""}` : ""}
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                {v.status !== "APPROVED" && (
                  <Button disabled={busyId === v.id} onClick={() => setStatus(v.id, "APPROVED")}>
                    Approve
                  </Button>
                )}
                {v.status === "PENDING" && (
                  <Button variant="secondary" disabled={busyId === v.id} onClick={() => setStatus(v.id, "REJECTED")}>
                    Reject
                  </Button>
                )}
                {v.status === "APPROVED" && (
                  <Button variant="secondary" disabled={busyId === v.id} onClick={() => setStatus(v.id, "SUSPENDED")}>
                    Suspend
                  </Button>
                )}
                {v.status === "SUSPENDED" && (
                  <Button variant="secondary" disabled={busyId === v.id} onClick={() => setStatus(v.id, "REJECTED")}>
                    Reject
                  </Button>
                )}
              </div>
            </Card>
          ))}
        </div>
      )}
    </PortalLayout>
  );
}
