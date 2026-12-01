"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { CreditCard, FileText, ShoppingBag, Wallet } from "lucide-react";
import { formatKES } from "@schoolmart/shared";
import { useAuth, getPrimaryRole, getDashboardPath } from "@/lib/auth-context";
import { adminOpsApi } from "@/lib/api";
import { getStaffNav } from "@/lib/admin-nav";
import { PortalLayout } from "@/components/layout/portal-layout";
import { Card, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";

type Stats = Awaited<ReturnType<typeof adminOpsApi.stats>>;
type Analytics = Awaited<ReturnType<typeof adminOpsApi.analytics>>;

export default function FinanceHomePage() {
  const { user, loading } = useAuth();
  const router = useRouter();
  const [stats, setStats] = useState<Stats | null>(null);
  const [analytics, setAnalytics] = useState<Analytics | null>(null);
  const staff = getStaffNav(user);

  useEffect(() => {
    if (!loading && !user) router.push("/login");
    if (user && !user.roles.some((r) => r.role === "SUPER_ADMIN" || r.role === "FINANCE")) {
      router.push(getDashboardPath(getPrimaryRole(user)));
    }
  }, [user, loading, router]);

  useEffect(() => {
    if (!user) return;
    adminOpsApi.stats().then(setStats).catch(() => setStats(null));
    adminOpsApi.analytics("30d").then(setAnalytics).catch(() => setAnalytics(null));
  }, [user]);

  if (loading || !user) return null;

  const cards = [
    { label: "Pending payments", value: stats?.pendingPayments ?? "—" },
    { label: "Needs review", value: stats?.paymentsNeedingReview ?? "—" },
    { label: "Failed (24h)", value: stats?.failedPayments24h ?? "—" },
    { label: "Paid last 24h", value: stats?.paidLast24h ?? "—" },
    {
      label: "GMV (30d)",
      value: analytics ? formatKES(analytics.kpis.gmvPaidMinor) : "—",
    },
    {
      label: "Payment success",
      value:
        analytics?.kpis.paymentSuccessRate == null
          ? "—"
          : `${Math.round(analytics.kpis.paymentSuccessRate * 100)}%`,
    },
  ];

  return (
    <PortalLayout title={staff.title} navItems={staff.items}>
      <div className="mb-6">
        <h2 className="text-2xl font-bold text-brand-ink">Finance desk</h2>
        <p className="text-brand-muted">
          Reconcile payments, refund orders, and settle vendor payouts.
        </p>
      </div>

      <div className="mb-8 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {cards.map((c) => (
          <Card key={c.label}>
            <p className="text-sm text-brand-muted">{c.label}</p>
            <p className="mt-1 text-2xl font-bold text-brand-ink">{c.value}</p>
          </Card>
        ))}
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <CreditCard className="h-5 w-5 text-brand-teal" /> Payments
            </CardTitle>
            <CardDescription>Review processing payments and run reconciliation.</CardDescription>
          </CardHeader>
          <Button href="/admin/payments">Open payments</Button>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <ShoppingBag className="h-5 w-5 text-brand-teal" /> Orders & refunds
            </CardTitle>
            <CardDescription>Look up orders and issue wallet or rail refunds.</CardDescription>
          </CardHeader>
          <Button href="/admin/orders">Open orders</Button>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Wallet className="h-5 w-5 text-brand-teal" /> Vendor payouts
            </CardTitle>
            <CardDescription>Mark offline M-Pesa / bank settlements as paid.</CardDescription>
          </CardHeader>
          <Button href="/admin/payouts">Open payouts</Button>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <FileText className="h-5 w-5 text-brand-teal" /> Audit trail
            </CardTitle>
            <CardDescription>Money-moving actions and refund history.</CardDescription>
          </CardHeader>
          <Button href="/admin/audit-logs" variant="secondary">
            View audit logs
          </Button>
        </Card>
      </div>

      {user.roles.some((r) => r.role === "SUPER_ADMIN") && (
        <p className="mt-6 text-sm text-brand-muted">
          Full control tower lives on the{" "}
          <Link href="/admin" className="font-semibold text-brand-teal hover:underline">
            admin dashboard
          </Link>
          .
        </p>
      )}
    </PortalLayout>
  );
}
