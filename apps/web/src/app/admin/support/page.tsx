"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { useAuth, getPrimaryRole, getDashboardPath } from "@/lib/auth-context";
import { supportApi, ApiError, type SupportTicket } from "@/lib/api";
import { getStaffNav } from "@/lib/admin-nav";
import { PortalLayout } from "@/components/layout/portal-layout";
import { Card, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input, Select } from "@/components/ui/input";
import { formatDate } from "@/lib/utils";
import { TICKET_CATEGORIES, TICKET_PRIORITIES, TICKET_STATUSES } from "@schoolmart/shared";

function statusClass(status: string) {
  if (status === "RESOLVED" || status === "CLOSED") return "bg-green-100 text-green-700";
  if (status === "IN_PROGRESS") return "bg-blue-100 text-blue-700";
  return "bg-amber-100 text-amber-700";
}

export default function SupportInboxPage() {
  const { user, loading } = useAuth();
  const router = useRouter();
  const staff = getStaffNav(user);
  const [tickets, setTickets] = useState<SupportTicket[]>([]);
  const [filter, setFilter] = useState("");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [detail, setDetail] = useState<SupportTicket | null>(null);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [reply, setReply] = useState("");
  const [busy, setBusy] = useState(false);
  const [showCreate, setShowCreate] = useState(false);
  const [createForm, setCreateForm] = useState({
    userEmail: "",
    subject: "",
    description: "",
    category: "OTHER",
    priority: "MEDIUM",
    orderRef: "",
  });

  useEffect(() => {
    if (!loading && !user) router.push("/login");
    if (user && !user.roles.some((r) => r.role === "SUPER_ADMIN" || r.role === "SUPPORT")) {
      router.push(getDashboardPath(getPrimaryRole(user)));
    }
  }, [user, loading, router]);

  const load = useCallback(async () => {
    const res = await supportApi.list({ status: filter || undefined });
    setTickets(res.tickets);
  }, [filter]);

  useEffect(() => {
    if (!user) return;
    load().catch(() => {});
  }, [user, load]);

  const openTicket = async (id: string) => {
    setSelectedId(id);
    setError("");
    setMessage("");
    setReply("");
    try {
      setDetail(await supportApi.get(id));
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Could not load ticket");
      setDetail(null);
    }
  };

  const setStatus = async (status: string) => {
    if (!selectedId) return;
    setBusy(true);
    setError("");
    try {
      await supportApi.update(selectedId, { status });
      setMessage(`Marked ${status.replace(/_/g, " ").toLowerCase()}`);
      await openTicket(selectedId);
      await load();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Update failed");
    } finally {
      setBusy(false);
    }
  };

  const sendReply = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedId || !reply.trim()) return;
    setBusy(true);
    setError("");
    try {
      const updated = await supportApi.addMessage(selectedId, reply.trim());
      setDetail(updated);
      setReply("");
      setMessage("Reply sent");
      await load();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Could not send reply");
    } finally {
      setBusy(false);
    }
  };

  const createTicket = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      const created = await supportApi.create({
        ...createForm,
        orderRef: createForm.orderRef.trim() || undefined,
      });
      setShowCreate(false);
      setCreateForm({
        userEmail: "",
        subject: "",
        description: "",
        category: "OTHER",
        priority: "MEDIUM",
        orderRef: "",
      });
      await load();
      await openTicket(created.id);
      setMessage("Ticket created");
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Could not create ticket");
    } finally {
      setBusy(false);
    }
  };

  if (loading || !user) return null;

  const openCount = tickets.filter((t) => t.status === "OPEN" || t.status === "IN_PROGRESS").length;

  return (
    <PortalLayout title={staff.title} navItems={staff.items}>
      <div className="mb-6 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h2 className="text-2xl font-bold text-brand-ink">Support inbox</h2>
          <p className="text-brand-muted">
            {tickets.length} tickets · {openCount} open or in progress
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Select
            label="Status"
            value={filter}
            onChange={(e) => setFilter(e.target.value)}
            options={[
              { value: "", label: "All" },
              ...TICKET_STATUSES.map((s) => ({ value: s, label: s.replace(/_/g, " ") })),
            ]}
          />
          <Button variant="secondary" onClick={() => setShowCreate((v) => !v)}>
            {showCreate ? "Cancel" : "New ticket"}
          </Button>
        </div>
      </div>

      {error && <div className="mb-4 rounded-xl bg-red-50 px-4 py-3 text-sm text-red-700">{error}</div>}
      {message && <div className="mb-4 rounded-xl bg-green-50 px-4 py-3 text-sm text-green-700">{message}</div>}

      {showCreate && (
        <Card className="mb-6">
          <CardHeader>
            <CardTitle>Create ticket</CardTitle>
            <CardDescription>Open a case on behalf of a parent or other user by email.</CardDescription>
          </CardHeader>
          <form onSubmit={createTicket} className="space-y-3">
            <Input
              label="User email"
              type="email"
              required
              value={createForm.userEmail}
              onChange={(e) => setCreateForm({ ...createForm, userEmail: e.target.value })}
            />
            <Input
              label="Subject"
              required
              value={createForm.subject}
              onChange={(e) => setCreateForm({ ...createForm, subject: e.target.value })}
            />
            <div>
              <label className="label" htmlFor="ticket-desc">Description</label>
              <textarea
                id="ticket-desc"
                className="input min-h-[100px]"
                required
                minLength={10}
                value={createForm.description}
                onChange={(e) => setCreateForm({ ...createForm, description: e.target.value })}
              />
            </div>
            <div className="grid gap-3 sm:grid-cols-3">
              <Select
                label="Category"
                value={createForm.category}
                onChange={(e) => setCreateForm({ ...createForm, category: e.target.value })}
                options={TICKET_CATEGORIES.map((c) => ({ value: c, label: c }))}
              />
              <Select
                label="Priority"
                value={createForm.priority}
                onChange={(e) => setCreateForm({ ...createForm, priority: e.target.value })}
                options={TICKET_PRIORITIES.map((p) => ({ value: p, label: p }))}
              />
              <Input
                label="Order ref (optional)"
                value={createForm.orderRef}
                onChange={(e) => setCreateForm({ ...createForm, orderRef: e.target.value })}
              />
            </div>
            <Button type="submit" disabled={busy}>
              Create ticket
            </Button>
          </form>
        </Card>
      )}

      <div className="grid gap-4 lg:grid-cols-2">
        <div className="space-y-3">
          {tickets.length === 0 ? (
            <Card>
              <CardHeader>
                <CardTitle>No tickets</CardTitle>
                <CardDescription>New parent or staff-created cases appear here.</CardDescription>
              </CardHeader>
            </Card>
          ) : (
            tickets.map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => openTicket(t.id)}
                className={`w-full rounded-2xl border px-4 py-3 text-left transition ${
                  selectedId === t.id ? "border-brand-teal bg-brand-surface" : "border-gray-100 bg-white hover:border-brand-teal/40"
                }`}
              >
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-semibold text-brand-ink">{t.subject}</span>
                  <span className={`rounded-full px-2 py-0.5 text-xs font-medium ${statusClass(t.status)}`}>
                    {t.status.replace(/_/g, " ")}
                  </span>
                </div>
                <p className="mt-1 text-sm text-brand-muted">
                  {t.requester
                    ? `${t.requester.firstName} ${t.requester.lastName} · ${t.requester.email ?? "—"}`
                    : t.userId.slice(0, 8)}
                  {" · "}
                  {t.category} · {t.priority}
                  {t.orderRef ? ` · ${t.orderRef}` : ""}
                </p>
                <p className="text-xs text-brand-muted">{formatDate(t.updatedAt)}</p>
              </button>
            ))
          )}
        </div>

        <div>
          {!detail ? (
            <Card>
              <CardHeader>
                <CardTitle>Select a ticket</CardTitle>
                <CardDescription>Read the thread, reply, and update status.</CardDescription>
              </CardHeader>
            </Card>
          ) : (
            <Card className="space-y-4">
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <h3 className="text-lg font-bold text-brand-ink">{detail.subject}</h3>
                  <span className={`rounded-full px-2 py-0.5 text-xs font-medium ${statusClass(detail.status)}`}>
                    {detail.status.replace(/_/g, " ")}
                  </span>
                </div>
                <p className="mt-1 text-sm text-brand-muted">
                  {detail.requester
                    ? `${detail.requester.firstName} ${detail.requester.lastName} · ${detail.requester.email ?? "—"} · ${detail.requester.phoneE164 ?? "—"}`
                    : "Unknown requester"}
                </p>
                <p className="text-sm text-brand-muted">
                  {detail.category} · {detail.priority}
                  {detail.orderRef ? ` · Order ${detail.orderRef}` : ""}
                </p>
              </div>

              <div className="flex flex-wrap gap-2">
                {detail.status !== "IN_PROGRESS" && (
                  <Button disabled={busy} onClick={() => setStatus("IN_PROGRESS")}>
                    Mark in progress
                  </Button>
                )}
                {detail.status !== "RESOLVED" && (
                  <Button variant="secondary" disabled={busy} onClick={() => setStatus("RESOLVED")}>
                    Resolve
                  </Button>
                )}
                {detail.status !== "CLOSED" && (
                  <Button variant="secondary" disabled={busy} onClick={() => setStatus("CLOSED")}>
                    Close
                  </Button>
                )}
                {detail.status !== "OPEN" && (
                  <Button variant="secondary" disabled={busy} onClick={() => setStatus("OPEN")}>
                    Reopen
                  </Button>
                )}
              </div>

              <div className="space-y-3 rounded-2xl bg-brand-surface p-3">
                {(detail.messages ?? []).map((m) => (
                  <div key={m.id} className="rounded-xl bg-white px-3 py-2 text-sm">
                    <p className="font-medium text-brand-ink">
                      {m.sender ? `${m.sender.firstName} ${m.sender.lastName}` : "User"}
                      <span className="ml-2 text-xs font-normal text-brand-muted">{formatDate(m.createdAt)}</span>
                    </p>
                    <p className="mt-1 whitespace-pre-wrap text-brand-muted">{m.body}</p>
                  </div>
                ))}
              </div>

              <form onSubmit={sendReply} className="space-y-3">
                <div>
                  <label className="label" htmlFor="reply">Reply</label>
                  <textarea
                    id="reply"
                    className="input min-h-[90px]"
                    value={reply}
                    onChange={(e) => setReply(e.target.value)}
                    placeholder="Update the parent…"
                    required
                  />
                </div>
                <Button type="submit" disabled={busy || !reply.trim()}>
                  Send reply
                </Button>
              </form>
            </Card>
          )}
        </div>
      </div>
    </PortalLayout>
  );
}
