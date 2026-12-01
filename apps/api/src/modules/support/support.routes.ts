import type { FastifyInstance } from "fastify";
import {
  addSupportMessageSchema,
  createSupportTicketSchema,
  updateSupportTicketSchema,
} from "@schoolmart/shared";
import { authenticate, requireParent, requireSuperAdminOrSupport } from "../../middleware/auth.js";
import { auditContextFromRequest } from "../audit/audit.service.js";
import { ValidationError } from "../../lib/errors.js";
import {
  addSupportMessage,
  createSupportTicket,
  getSupportTicket,
  listMySupportTickets,
  listSupportTickets,
  updateSupportTicket,
} from "./support.service.js";

export async function adminSupportRoutes(app: FastifyInstance) {
  app.get("/support/tickets", { preHandler: [authenticate, requireSuperAdminOrSupport()] }, async (req, reply) => {
    const query = req.query as { status?: string; limit?: string };
    const tickets = await listSupportTickets({
      status: query.status,
      limit: parseInt(query.limit ?? "50", 10),
    });
    return reply.send({ tickets });
  });

  app.get("/support/tickets/:id", { preHandler: [authenticate, requireSuperAdminOrSupport()] }, async (req, reply) => {
    const { id } = req.params as { id: string };
    return reply.send(await getSupportTicket(id));
  });

  app.post("/support/tickets", { preHandler: [authenticate, requireSuperAdminOrSupport()] }, async (req, reply) => {
    const parsed = createSupportTicketSchema.safeParse(req.body);
    if (!parsed.success) throw new ValidationError("Validation failed", parsed.error.flatten());
    const ticket = await createSupportTicket(
      parsed.data,
      req.user!.sub,
      auditContextFromRequest(req, req.user!.sub),
      { asStaff: true },
    );
    return reply.status(201).send(ticket);
  });

  app.patch("/support/tickets/:id", { preHandler: [authenticate, requireSuperAdminOrSupport()] }, async (req, reply) => {
    const { id } = req.params as { id: string };
    const parsed = updateSupportTicketSchema.safeParse(req.body);
    if (!parsed.success) throw new ValidationError("Validation failed", parsed.error.flatten());
    const ticket = await updateSupportTicket(id, parsed.data, auditContextFromRequest(req, req.user!.sub));
    return reply.send(ticket);
  });

  app.post(
    "/support/tickets/:id/messages",
    { preHandler: [authenticate, requireSuperAdminOrSupport()] },
    async (req, reply) => {
      const { id } = req.params as { id: string };
      const parsed = addSupportMessageSchema.safeParse(req.body);
      if (!parsed.success) throw new ValidationError("Validation failed", parsed.error.flatten());
      const ticket = await addSupportMessage(
        id,
        parsed.data,
        req.user!.sub,
        auditContextFromRequest(req, req.user!.sub),
      );
      return reply.send(ticket);
    },
  );
}

export async function parentSupportRoutes(app: FastifyInstance) {
  app.get("/support/tickets", { preHandler: [authenticate, requireParent()] }, async (req, reply) => {
    return reply.send({ tickets: await listMySupportTickets(req.user!.sub) });
  });

  app.post("/support/tickets", { preHandler: [authenticate, requireParent()] }, async (req, reply) => {
    const parsed = createSupportTicketSchema.safeParse(req.body);
    if (!parsed.success) throw new ValidationError("Validation failed", parsed.error.flatten());
    const ticket = await createSupportTicket(
      parsed.data,
      req.user!.sub,
      auditContextFromRequest(req, req.user!.sub),
      { asStaff: false },
    );
    return reply.status(201).send(ticket);
  });
}
