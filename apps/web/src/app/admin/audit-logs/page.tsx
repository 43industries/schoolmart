"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { useAuth, getPrimaryRole, getDashboardPath } from "@/lib/auth-context";
import { adminApi } from "@/lib/api";
import { getStaffNav } from "@/lib/admin-nav";
import { PortalLayout } from "@/components/layout/portal-layout";
import { Card } from "@/components/ui/card";
import { formatDate } from "@/lib/utils";

interface AuditLog {
  id: string;
  action: string;
  resourceType: string;
  resourceId: string | null;
  createdAt: string;
  actor: { firstName: string; lastName: string; email: string | null } | null;
}

export default function AuditLogsPage() {
  const { user, loading } = useAuth();
  const router = useRouter();
  const staff = getStaffNav(user);
  const [logs, setLogs] = useState<AuditLog[]>([]);

  useEffect(() => {
    if (!loading && !user) router.push("/login");
    if (
      user &&
      !user.roles.some((r) => r.role === "SUPER_ADMIN" || r.role === "FINANCE" || r.role === "SUPPORT")
    ) {
      router.push(getDashboardPath(getPrimaryRole(user)));
    }
  }, [user, loading, router]);

  useEffect(() => {
    if (!user) return;
    adminApi.auditLogs().then((res) => setLogs(res.logs as AuditLog[])).catch(() => {});
  }, [user]);

  if (loading || !user) return null;

  return (
    <PortalLayout title={staff.title} navItems={staff.items}>
      <div className="mb-6">
        <h2 className="text-2xl font-bold text-brand-ink">Audit Logs</h2>
        <p className="text-brand-muted">Platform activity and security events.</p>
      </div>

      <div className="space-y-2">
        {logs.map((log) => (
          <Card key={log.id} className="py-3">
            <div className="flex items-start justify-between gap-4">
              <div>
                <p className="text-sm font-medium text-brand-ink">{log.action}</p>
                <p className="text-xs text-brand-muted">
                  {log.resourceType}{log.resourceId ? ` · ${log.resourceId.slice(0, 8)}...` : ""}
                </p>
                {log.actor && (
                  <p className="text-xs text-brand-muted">
                    by {log.actor.firstName} {log.actor.lastName}
                  </p>
                )}
              </div>
              <p className="shrink-0 text-xs text-brand-muted">{formatDate(log.createdAt)}</p>
            </div>
          </Card>
        ))}
        {logs.length === 0 && <p className="text-brand-muted">No audit logs yet.</p>}
      </div>
    </PortalLayout>
  );
}
