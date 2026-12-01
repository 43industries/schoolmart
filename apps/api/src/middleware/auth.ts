import type { FastifyRequest, FastifyReply } from "fastify";
import { Role, ScopeType } from "@schoolmart/db";
import { verifyAccessToken, type TokenPayload } from "../modules/auth/auth.service.js";
import { ForbiddenError, UnauthorizedError } from "../lib/errors.js";

declare module "fastify" {
  interface FastifyRequest {
    user?: TokenPayload;
  }
}

export async function authenticate(req: FastifyRequest, _reply: FastifyReply) {
  const authHeader = req.headers.authorization;
  const cookieToken = (req.cookies as Record<string, string | undefined>)?.accessToken;
  const bearer = authHeader?.startsWith("Bearer ") ? authHeader.slice(7) : undefined;

  // Prefer Bearer, but fall back to cookie when sessionStorage holds a stale JWT.
  if (bearer) {
    try {
      req.user = verifyAccessToken(bearer);
      return;
    } catch {
      // try cookie next
    }
  }

  if (cookieToken) {
    req.user = verifyAccessToken(cookieToken);
    return;
  }

  throw new UnauthorizedError(bearer ? "Invalid or expired token" : undefined);
}

export function requireRole(...roles: Role[]) {
  return async (req: FastifyRequest, _reply: FastifyReply) => {
    if (!req.user) throw new UnauthorizedError();
    const hasRole = req.user.roles.some((r) => roles.includes(r.role));
    if (!hasRole) throw new ForbiddenError("Insufficient permissions");
  };
}

export function requireSchoolAdmin(schoolIdParam = "id") {
  return async (req: FastifyRequest, _reply: FastifyReply) => {
    if (!req.user) throw new UnauthorizedError();
    const schoolId = (req.params as Record<string, string>)[schoolIdParam];
    if (!schoolId) throw new ForbiddenError();

    const isSuperAdmin = req.user.roles.some((r) => r.role === Role.SUPER_ADMIN);
    if (isSuperAdmin) return;

    const isSchoolAdmin = req.user.roles.some(
      (r) => r.role === Role.SCHOOL_ADMIN && r.scopeType === ScopeType.SCHOOL && r.scopeId === schoolId,
    );
    if (!isSchoolAdmin) throw new ForbiddenError("Not authorized for this school");
  };
}

export function requireParent() {
  return requireRole(Role.PARENT);
}

export function requireStudent() {
  return requireRole(Role.STUDENT);
}

export function requireVendor() {
  return async (req: FastifyRequest, _reply: FastifyReply) => {
    if (!req.user) throw new UnauthorizedError();
    const isSuperAdmin = req.user.roles.some((r) => r.role === Role.SUPER_ADMIN);
    if (isSuperAdmin) return;
    const hasVendor = req.user.roles.some(
      (r) => r.role === Role.VENDOR && r.scopeType === ScopeType.VENDOR && !!r.scopeId,
    );
    if (!hasVendor) throw new ForbiddenError("Vendor access required");
  };
}

export function getVendorIdFromUser(user: TokenPayload): string | null {
  const role = user.roles.find(
    (r) => r.role === Role.VENDOR && r.scopeType === ScopeType.VENDOR && r.scopeId,
  );
  return role?.scopeId ?? null;
}

export function requireDriver() {
  return async (req: FastifyRequest, _reply: FastifyReply) => {
    if (!req.user) throw new UnauthorizedError();
    const hasDriver = req.user.roles.some((r) => r.role === Role.DRIVER && !!r.scopeId);
    if (!hasDriver) throw new ForbiddenError("Delivery agent access required");
  };
}

/** DRIVER roles are scoped to their DeliveryPartner id. */
export function getDeliveryPartnerIdFromUser(user: TokenPayload): string | null {
  return user.roles.find((r) => r.role === Role.DRIVER && r.scopeId)?.scopeId ?? null;
}

export function requireSuperAdmin() {
  return requireRole(Role.SUPER_ADMIN);
}

export function requireSuperAdminOrFinance() {
  return requireRole(Role.SUPER_ADMIN, Role.FINANCE);
}

export function requireSuperAdminOrSupport() {
  return requireRole(Role.SUPER_ADMIN, Role.SUPPORT);
}

/** Finance + support ops that need order visibility. */
export function requirePlatformOps() {
  return requireRole(Role.SUPER_ADMIN, Role.FINANCE, Role.SUPPORT);
}
