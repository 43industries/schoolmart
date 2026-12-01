"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { formatKES } from "@schoolmart/shared";
import { useAuth, getPrimaryRole, getDashboardPath } from "@/lib/auth-context";
import { adminApi, ApiError, type Product } from "@/lib/api";
import { getStaffNav } from "@/lib/admin-nav";
import { PortalLayout } from "@/components/layout/portal-layout";
import { Card, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";

function statusClass(status: string) {
  if (status === "ACTIVE") return "bg-green-100 text-green-700";
  if (status === "DRAFT") return "bg-amber-100 text-amber-700";
  return "bg-red-100 text-red-700";
}

export default function AdminProductsPage() {
  const { user, loading } = useAuth();
  const router = useRouter();
  const staff = getStaffNav(user);
  const [products, setProducts] = useState<Product[]>([]);
  const [error, setError] = useState("");
  const [busyId, setBusyId] = useState<string | null>(null);

  useEffect(() => {
    if (!loading && !user) router.push("/login");
    if (user && !user.roles.some((r) => r.role === "SUPER_ADMIN")) {
      router.push(getDashboardPath(getPrimaryRole(user)));
    }
  }, [user, loading, router]);

  const load = useCallback(async () => {
    const res = await adminApi.products();
    setProducts(res.products);
  }, []);

  useEffect(() => {
    if (!user) return;
    load().catch(() => {});
  }, [user, load]);

  const setStatus = async (id: string, status: "ACTIVE" | "INACTIVE" | "ARCHIVED") => {
    setBusyId(id);
    setError("");
    try {
      await adminApi.updateProduct(id, { status });
      await load();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Update failed");
    } finally {
      setBusyId(null);
    }
  };

  if (loading || !user) return null;

  return (
    <PortalLayout title={staff.title} navItems={staff.items}>
      <div className="mb-6">
        <h2 className="text-2xl font-bold text-brand-ink">Products</h2>
        <p className="text-brand-muted">
          {products.length} catalog products. Activate or take items offline for platform moderation.
        </p>
      </div>

      {error && <div className="mb-4 rounded-xl bg-red-50 px-4 py-3 text-sm text-red-700">{error}</div>}

      {products.length === 0 ? (
        <Card>
          <CardHeader>
            <CardTitle>No products yet</CardTitle>
            <CardDescription>Vendor catalog items appear here after vendors publish them.</CardDescription>
          </CardHeader>
        </Card>
      ) : (
        <div className="space-y-3">
          {products.map((p) => (
            <Card key={p.id} className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <p className="font-semibold text-brand-ink">{p.name}</p>
                  <span className={`rounded-full px-2 py-0.5 text-xs font-medium ${statusClass(p.status)}`}>
                    {p.status}
                  </span>
                </div>
                <p className="text-sm text-brand-muted">
                  {p.vendor?.name} · {p.category?.name ?? "Uncategorized"} · stock {p.inventory?.availableQty ?? 0}
                </p>
                <p className="font-bold text-brand-teal">{formatKES(p.priceMinor)}</p>
              </div>
              <div className="flex flex-wrap gap-2">
                {p.status !== "ACTIVE" && (
                  <Button disabled={busyId === p.id} onClick={() => setStatus(p.id, "ACTIVE")}>
                    Activate
                  </Button>
                )}
                {p.status === "ACTIVE" && (
                  <Button variant="secondary" disabled={busyId === p.id} onClick={() => setStatus(p.id, "INACTIVE")}>
                    Deactivate
                  </Button>
                )}
                {p.status !== "ARCHIVED" && (
                  <Button variant="secondary" disabled={busyId === p.id} onClick={() => setStatus(p.id, "ARCHIVED")}>
                    Archive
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
