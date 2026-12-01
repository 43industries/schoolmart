import { prisma, TicketPriority, TicketStatus } from "@schoolmart/db";
import type {
  AddSupportMessageInput,
  CreateSupportTicketInput,
  UpdateSupportTicketInput,
} from "@schoolmart/shared";
import { NotFoundError, ValidationError } from "../../lib/errors.js";
import { writeAuditLog, type AuditContext } from "../audit/audit.service.js";

const userSelect = {
  id: true,
  firstName: true,
  lastName: true,
  email: true,
  phoneE164: true,
} as const;

async function attachUsers<T extends { userId: string; assignedTo: string | null }>(tickets: T[]) {
  const ids = Array.from(
    new Set(tickets.flatMap((t) => [t.userId, t.assignedTo].filter((id): id is string => Boolean(id)))),
  );
  if (ids.length === 0) return tickets.map((t) => ({ ...t, requester: null, assignee: null }));
  const users = await prisma.user.findMany({ where: { id: { in: ids } }, select: userSelect });
  const byId = new Map(users.map((u) => [u.id, u]));
  return tickets.map((t) => ({
    ...t,
    requester: byId.get(t.userId) ?? null,
    assignee: t.assignedTo ? byId.get(t.assignedTo) ?? null : null,
  }));
}

export async function listSupportTickets(filters: { status?: string; limit?: number } = {}) {
  const status =
    filters.status && Object.values(TicketStatus).includes(filters.status as TicketStatus)
      ? (filters.status as TicketStatus)
      : undefined;
  const tickets = await prisma.supportTicket.findMany({
    where: status ? { status } : undefined,
    orderBy: [{ status: "asc" }, { updatedAt: "desc" }],
    take: Math.min(200, Math.max(1, filters.limit ?? 50)),
    include: { _count: { select: { messages: true } } },
  });
  return attachUsers(tickets);
}

export async function getSupportTicket(id: string) {
  const ticket = await prisma.supportTicket.findUnique({
    where: { id },
    include: {
      messages: { orderBy: { createdAt: "asc" } },
    },
  });
  if (!ticket) throw new NotFoundError("Support ticket not found");
  const [enriched] = await attachUsers([ticket]);
  const senderIds = Array.from(new Set(ticket.messages.map((m) => m.senderId)));
  const senders = senderIds.length
    ? await prisma.user.findMany({ where: { id: { in: senderIds } }, select: userSelect })
    : [];
  const senderById = new Map(senders.map((u) => [u.id, u]));
  return {
    ...enriched,
    messages: ticket.messages.map((m) => ({
      ...m,
      sender: senderById.get(m.senderId) ?? null,
    })),
  };
}

export async function createSupportTicket(
  input: CreateSupportTicketInput,
  actorUserId: string,
  ctx: AuditContext,
  opts: { asStaff: boolean } = { asStaff: false },
) {
  let userId = actorUserId;
  if (opts.asStaff && input.userEmail) {
    const user = await prisma.user.findUnique({ where: { email: input.userEmail } });
    if (!user) throw new ValidationError("No user found with that email");
    userId = user.id;
  } else if (opts.asStaff && !input.userEmail) {
    throw new ValidationError("userEmail is required when creating a ticket as staff");
  }

  const ticket = await prisma.supportTicket.create({
    data: {
      userId,
      subject: input.subject,
      description: input.description,
      category: input.category,
      priority: input.priority as TicketPriority,
      orderRef: input.orderRef?.trim() || null,
      assignedTo: opts.asStaff ? actorUserId : null,
      status: opts.asStaff ? TicketStatus.IN_PROGRESS : TicketStatus.OPEN,
      messages: {
        create: {
          senderId: actorUserId,
          body: input.description,
        },
      },
    },
  });

  await writeAuditLog({
    action: "SUPPORT_TICKET_CREATED",
    resourceType: "SupportTicket",
    resourceId: ticket.id,
    metadata: { subject: ticket.subject, category: ticket.category, forUserId: userId },
    context: ctx,
  });

  return getSupportTicket(ticket.id);
}

export async function updateSupportTicket(
  id: string,
  input: UpdateSupportTicketInput,
  ctx: AuditContext,
) {
  const existing = await prisma.supportTicket.findUnique({ where: { id } });
  if (!existing) throw new NotFoundError("Support ticket not found");

  const ticket = await prisma.supportTicket.update({
    where: { id },
    data: {
      ...(input.status ? { status: input.status as TicketStatus } : {}),
      ...(input.priority ? { priority: input.priority as TicketPriority } : {}),
      ...(input.assignedTo !== undefined ? { assignedTo: input.assignedTo } : {}),
    },
  });

  await writeAuditLog({
    action: "SUPPORT_TICKET_UPDATED",
    resourceType: "SupportTicket",
    resourceId: id,
    metadata: input,
    context: ctx,
  });

  return ticket;
}

export async function addSupportMessage(
  id: string,
  input: AddSupportMessageInput,
  senderId: string,
  ctx: AuditContext,
) {
  const existing = await prisma.supportTicket.findUnique({ where: { id } });
  if (!existing) throw new NotFoundError("Support ticket not found");

  const message = await prisma.$transaction(async (tx) => {
    const created = await tx.supportMessage.create({
      data: { ticketId: id, senderId, body: input.body },
    });
    await tx.supportTicket.update({
      where: { id },
      data: {
        updatedAt: new Date(),
        ...(existing.status === TicketStatus.OPEN && existing.userId !== senderId
          ? { status: TicketStatus.IN_PROGRESS, assignedTo: existing.assignedTo ?? senderId }
          : {}),
      },
    });
    return created;
  });

  await writeAuditLog({
    action: "SUPPORT_TICKET_MESSAGE",
    resourceType: "SupportTicket",
    resourceId: id,
    metadata: { messageId: message.id },
    context: ctx,
  });

  return getSupportTicket(id);
}

export async function listMySupportTickets(userId: string) {
  const tickets = await prisma.supportTicket.findMany({
    where: { userId },
    orderBy: { updatedAt: "desc" },
    take: 50,
    include: { _count: { select: { messages: true } } },
  });
  return attachUsers(tickets);
}
