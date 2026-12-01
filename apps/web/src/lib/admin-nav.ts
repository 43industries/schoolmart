export type AdminNavItem = { href: string; label: string };

export const adminNavItems: AdminNavItem[] = [
  { href: "/admin", label: "Dashboard" },
  { href: "/admin/schools", label: "Schools" },
  { href: "/admin/vendors", label: "Vendors" },
  { href: "/admin/products", label: "Products" },
  { href: "/admin/orders", label: "Orders" },
  { href: "/admin/payments", label: "Payments" },
  { href: "/admin/payouts", label: "Payouts" },
  { href: "/admin/deliveries", label: "Delivery Agents" },
  { href: "/admin/support", label: "Support" },
  { href: "/admin/audit-logs", label: "Audit Logs" },
  { href: "/admin/settings", label: "Settings" },
];

export const financeNavItems: AdminNavItem[] = [
  { href: "/admin/finance", label: "Finance Home" },
  { href: "/admin/payments", label: "Payments" },
  { href: "/admin/orders", label: "Orders" },
  { href: "/admin/payouts", label: "Payouts" },
  { href: "/admin/audit-logs", label: "Audit Logs" },
];

export const supportNavItems: AdminNavItem[] = [
  { href: "/admin/support", label: "Inbox" },
  { href: "/admin/orders", label: "Order Lookup" },
  { href: "/admin/audit-logs", label: "Audit Logs" },
];

export function getStaffNav(user: { roles: Array<{ role: string }> } | null | undefined): {
  title: string;
  items: AdminNavItem[];
} {
  if (user?.roles.some((r) => r.role === "SUPER_ADMIN")) {
    return { title: "Super Admin", items: adminNavItems };
  }
  if (user?.roles.some((r) => r.role === "FINANCE")) {
    return { title: "Finance", items: financeNavItems };
  }
  if (user?.roles.some((r) => r.role === "SUPPORT")) {
    return { title: "Support", items: supportNavItems };
  }
  return { title: "Admin", items: adminNavItems };
}
