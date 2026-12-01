/**
 * Browser API base.
 * - Local: NEXT_PUBLIC_API_URL or http://localhost:4000/api/v1
 * - Vercel without NEXT_PUBLIC_API_URL: same-origin /api/v1 (rewritten to API_ORIGIN)
 */
const API_URL = (() => {
  const fromEnv = (process.env.NEXT_PUBLIC_API_URL ?? "").trim().replace(/\/$/, "");
  if (fromEnv) return fromEnv;
  if (process.env.NEXT_PUBLIC_VERCEL_ENV || process.env.VERCEL) return "/api/v1";
  return "http://localhost:4000/api/v1";
})();
const ACCESS_TOKEN_KEY = "schoolmart_access_token";

export class ApiError extends Error {
  constructor(
    public status: number,
    message: string,
    public code?: string,
    public details?: unknown,
    public requestId?: string,
  ) {
    super(message);
    this.name = "ApiError";
  }
}

export function getAccessToken(): string | null {
  if (typeof window === "undefined") return null;
  return sessionStorage.getItem(ACCESS_TOKEN_KEY);
}

export function setAccessToken(token: string | null) {
  if (typeof window === "undefined") return;
  if (token) sessionStorage.setItem(ACCESS_TOKEN_KEY, token);
  else sessionStorage.removeItem(ACCESS_TOKEN_KEY);
}

interface RequestOptions extends Omit<RequestInit, "body"> {
  body?: unknown;
}

export async function api<T>(path: string, options: RequestOptions = {}): Promise<T> {
  const { body, headers, ...rest } = options;
  const token = getAccessToken();
  const url = `${API_URL}${path}`;

  const isFormData = typeof FormData !== "undefined" && body instanceof FormData;
  let res: Response;
  try {
    res = await fetch(url, {
      ...rest,
      credentials: "include",
      headers: {
        ...(body !== undefined && !isFormData ? { "Content-Type": "application/json" } : {}),
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
        ...headers,
      },
      body: body !== undefined ? (isFormData ? (body as FormData) : JSON.stringify(body)) : undefined,
    });
  } catch {
    throw new ApiError(
      0,
      `Cannot reach API at ${API_URL}. On Vercel, set API_ORIGIN to your Render host (https://….onrender.com) or NEXT_PUBLIC_API_URL to …/api/v1, then redeploy. Locally use http://localhost:3000 with the API on :4000.`,
      "NETWORK_ERROR",
    );
  }

  const data = await res.json().catch(() => ({}));

  if (!res.ok) {
    const requestId = typeof data.requestId === "string" ? data.requestId : undefined;
    if (process.env.NODE_ENV === "development") {
      console.error("[api]", path, res.status, requestId ?? "(no requestId)", data.message ?? "Request failed");
    }
    throw new ApiError(res.status, data.message ?? "Request failed", data.error, data.details, requestId);
  }

  return data as T;
}

/** Fetch an authenticated binary response (e.g. a private logbook download). */
export async function apiBlob(path: string): Promise<Blob> {
  const token = getAccessToken();
  const res = await fetch(`${API_URL}${path}`, {
    credentials: "include",
    headers: token ? { Authorization: `Bearer ${token}` } : {},
  });
  if (!res.ok) {
    const data = await res.json().catch(() => ({}));
    throw new ApiError(res.status, data.message ?? "Download failed", data.error);
  }
  return res.blob();
}

export interface UserProfile {
  id: string;
  email: string | null;
  phone: string | null;
  firstName: string;
  lastName: string;
  status: string;
  roles: Array<{ role: string; scopeType: string; scopeId: string | null }>;
  hasParentProfile: boolean;
  createdAt: string;
}

export interface School {
  id: string;
  name: string;
  town: string;
  county?: string;
  type?: string;
  boardingSupported?: boolean;
}

export interface ParentLink {
  id: string;
  status: string;
  relationship: string;
  claimedFirstName?: string | null;
  claimedMiddleName?: string | null;
  claimedLastName?: string | null;
  classTeacherName?: string | null;
  approvedAt: string | null;
  student: {
    id: string;
    firstName: string;
    middleName?: string | null;
    lastName: string;
    preferredName?: string | null;
    studentNumber: string;
    grade: string;
    className?: string;
    boardingStatus?: string;
    school: { id: string; name: string; town: string };
  };
  createdAt: string;
}

export const authApi = {
  register: (data: {
    email?: string;
    phone?: string;
    password: string;
    firstName: string;
    lastName: string;
    child: {
      firstName: string;
      middleName?: string;
      lastName: string;
      schoolId: string;
      studentNumber: string;
      grade: string;
      classTeacherName: string;
      relationship: string;
    };
  }) =>
    api<{ success: boolean; userId: string; linkId: string }>("/auth/register", { method: "POST", body: data }),

  login: (data: { identifier: string; password: string }) =>
    api<{
      accessToken: string;
      refreshToken: string;
      user: { sub: string; roles: UserProfile["roles"] };
      profile?: UserProfile;
    }>("/auth/login", { method: "POST", body: data }),

  logout: () => api<{ success: boolean }>("/auth/logout", { method: "POST" }),

  refresh: () =>
    api<{ accessToken: string; refreshToken: string }>("/auth/refresh", {
      method: "POST",
      body: {},
    }),

  me: () => api<UserProfile>("/users/me"),
};

export const vendorsApi = {
  register: (data: Record<string, unknown>) =>
    api<{ success: boolean; userId: string; vendorId: string; status: string; message: string }>(
      "/vendors/register",
      { method: "POST", body: data },
    ),
};

export const deliveriesApi = {
  register: (data: Record<string, unknown> | FormData) =>
    api<{ success: boolean; userId: string; partnerId: string; status: string; message: string }>(
      "/deliveries/register",
      { method: "POST", body: data },
    ),
};

export const schoolsApi = {
  list: () => api<{ schools: School[] }>("/schools"),
  get: (id: string) => api<School>(`/schools/${id}`),
};

export const parentsApi = {
  children: () => api<{ children: ParentLink[] }>("/parents/children"),
  linkChild: (data: {
    firstName: string;
    middleName?: string;
    lastName: string;
    schoolId: string;
    studentNumber: string;
    grade: string;
    classTeacherName: string;
    relationship: string;
  }) => api<ParentLink>("/parents/children/link", { method: "POST", body: data }),
};

export interface ParentWalletSummary {
  studentId: string;
  student: {
    id: string;
    firstName: string;
    lastName: string;
    studentNumber: string;
    school: { id: string; name: string };
  };
  wallet: {
    id: string;
    balanceMinor: number;
    currency: string;
    lowBalanceThresholdMinor: number;
    rules: Array<{
      id: string;
      category: string;
      period: string;
      limitMinor: number;
      requiresApproval: boolean;
    }>;
    updatedAt: string;
  };
}

export interface ParentWalletDetail extends ParentWalletSummary {
  wallet: ParentWalletSummary["wallet"] & {
    transactions: Array<{
      id: string;
      type: string;
      amountMinor: number;
      balanceAfterMinor: number;
      description: string | null;
      referenceId: string | null;
      createdAt: string;
    }>;
  };
}

export const walletsApi = {
  list: () => api<{ wallets: ParentWalletSummary[] }>("/parents/wallets"),
  get: (studentId: string) => api<ParentWalletDetail>(`/parents/wallets/${studentId}`),
  fund: (data: {
    studentId: string;
    amountMinor: number;
    method?: "MPESA" | "CARD" | "BANK" | "OTHER";
    phone?: string;
  }) =>
    api<{
      payment: {
        id: string;
        status: string;
        method: string;
        amountMinor: number;
        provider: string;
        providerRef: string | null;
      };
      instructions?: string;
      balanceMinor?: number;
      requiresConfirmation?: boolean;
    }>("/parents/wallets/fund", { method: "POST", body: data }),
  upsertRule: (data: {
    studentId: string;
    category: string;
    period: string;
    limitMinor: number;
    requiresApproval?: boolean;
  }) => api<{ id: string }>("/parents/wallets/rules", { method: "PUT", body: data }),
  deleteRule: (ruleId: string) =>
    api<{ success: boolean }>(`/parents/wallets/rules/${ruleId}`, { method: "DELETE" }),
  spendRequests: () =>
    api<{
      requests: Array<{
        id: string;
        amountMinor: number;
        category: string;
        status: string;
        notes: string | null;
        createdAt: string;
        student: { id: string; firstName: string; lastName: string; studentNumber: string };
      }>;
    }>("/parents/wallets/spend-requests"),
  reviewSpend: (data: { spendRequestId: string; action: "APPROVE" | "REJECT" }) =>
    api<
      | { id: string; status: string }
      | {
          status: "COMPLETED";
          order: { id: string; orderNumber: string; totalMinor: number };
        }
    >("/parents/wallets/spend-requests/review", { method: "POST", body: data }),
};

export const paymentsApi = {
  get: (id: string) =>
    api<{
      payment: {
        id: string;
        status: string;
        provider: string;
        providerRef: string | null;
        purpose: string;
        amountMinor: number;
      };
      balanceMinor?: number;
      order?: { id: string; orderNumber: string; totalMinor: number; status: string };
    }>(`/payments/${id}`),
  completeMock: (data: { providerRef: string; status?: "SUCCEEDED" | "FAILED" }) =>
    api<{
      payment: { id: string; status: string; providerRef: string | null; purpose: string };
      balanceMinor?: number;
      order?: { id: string; orderNumber: string; totalMinor: number; status: string };
      alreadyFinal?: boolean;
    }>("/payments/mock/complete", { method: "POST", body: data }),
};

export const adminApi = {
  schools: () => api<{ schools: unknown[] }>("/admin/schools"),
  createSchool: (data: {
    name: string;
    slug: string;
    type: string;
    county: string;
    town: string;
    addressLine?: string;
    boardingSupported?: boolean;
    collectionPinRequired?: boolean;
  }) => api<Record<string, unknown>>("/admin/schools", { method: "POST", body: data }),
  updateSchool: (id: string, data: Record<string, unknown>) =>
    api<Record<string, unknown>>(`/admin/schools/${id}`, { method: "PATCH", body: data }),
  auditLogs: (page = 1) => api<{ logs: unknown[]; pagination: unknown }>(`/admin/audit-logs?page=${page}`),
  vendors: () => api<{ vendors: Vendor[] }>("/admin/vendors"),
  categories: () => api<{ categories: Category[] }>("/admin/categories"),
  products: () => api<{ products: Product[] }>("/admin/products"),
  updateProduct: (id: string, data: Record<string, unknown>) =>
    api<Product>(`/admin/products/${id}`, { method: "PATCH", body: data }),
  createVendor: (data: { name: string; slug: string; description?: string; contactEmail?: string }) =>
    api<Vendor>("/admin/vendors", { method: "POST", body: data }),
  updateVendor: (id: string, data: Partial<Vendor>) =>
    api<Vendor>(`/admin/vendors/${id}`, { method: "PATCH", body: data }),
  createProduct: (data: Record<string, unknown>) =>
    api<Product>("/admin/products", { method: "POST", body: data }),
  openPayouts: () =>
    api<{
      payables: Array<{
        ledgerEntryId: string;
        orderId: string;
        orderNumber: string | null;
        amountMinor: number;
        currency: string;
        createdAt: string;
        vendor: {
          id: string;
          name: string;
          payoutMpesaPhone: string | null;
          payoutBankName: string | null;
          payoutAccountName: string | null;
          payoutAccountNumber: string | null;
        } | null;
      }>;
      totalOpenMinor: number;
    }>("/admin/payouts/open"),
  payouts: () =>
    api<{
      payouts: Array<{
        id: string;
        vendorId: string;
        amountMinor: number;
        status: string;
        orderIds: string[];
        providerRef: string | null;
        notes: string | null;
        settledAt: string | null;
        createdAt: string;
        vendor: { id: string; name: string };
      }>;
    }>("/admin/payouts"),
  settlePayout: (data: {
    vendorId: string;
    orderIds: string[];
    providerRef?: string;
    notes?: string;
  }) =>
    api<{ payout: { id: string; amountMinor: number; status: string } }>("/admin/payouts/settle", {
      method: "POST",
      body: data,
    }),
};

export interface Vendor {
  id: string;
  name: string;
  slug: string;
  status: string;
  description?: string | null;
  contactEmail?: string | null;
  contactPhone?: string | null;
  contactPersonName?: string | null;
  contactPersonPhone?: string | null;
  websiteUrl?: string | null;
  county?: string | null;
  town?: string | null;
  addressLine?: string | null;
  _count?: { products: number };
}

export interface Category {
  id: string;
  name: string;
  slug: string;
  description?: string | null;
}

export interface Product {
  id: string;
  name: string;
  slug: string;
  description?: string | null;
  priceMinor: number;
  status: string;
  images?: string[] | null;
  vendor?: { id: string; name: string };
  category?: { id: string; name: string } | null;
  inventory?: { availableQty: number } | null;
}

/** Resolve product/media paths for <img src> across local, Vercel proxy, and absolute API URL. */
export function resolveMediaUrl(pathOrUrl: string | null | undefined): string {
  if (!pathOrUrl) return "";
  if (/^(https?:|data:|blob:)/i.test(pathOrUrl)) return pathOrUrl;
  const path = pathOrUrl.startsWith("/") ? pathOrUrl : `/${pathOrUrl}`;
  if (API_URL.startsWith("http")) {
    const origin = API_URL.replace(/\/api\/v1\/?$/, "");
    return `${origin}${path}`;
  }
  return path;
}

export function productPrimaryImage(product: { images?: string[] | null }): string | null {
  const images = product.images;
  if (!Array.isArray(images) || images.length === 0) return null;
  const first = images.find((v) => typeof v === "string" && v.length > 0);
  return first ?? null;
}

export interface CartResponse {
  id: string | null;
  schoolId?: string | null;
  studentId?: string | null;
  items: Array<{
    id: string;
    productId: string;
    quantity: number;
    lineTotalMinor: number;
    product: {
      id: string;
      name: string;
      priceMinor: number;
      vendor: { id: string; name: string };
      availableQty: number;
    };
  }>;
  subtotalMinor: number;
  itemCount: number;
}

export const catalogApi = {
  search: (params: { schoolId: string; q?: string; categoryId?: string; page?: number }) => {
    const qs = new URLSearchParams();
    qs.set("schoolId", params.schoolId);
    if (params.q) qs.set("q", params.q);
    if (params.categoryId) qs.set("categoryId", params.categoryId);
    if (params.page) qs.set("page", String(params.page));
    return api<{ products: Product[]; pagination: { total: number; pages: number } }>(`/catalog/search?${qs}`);
  },
  product: (id: string) => api<Product>(`/catalog/products/${id}`),
  categories: () => api<{ categories: Category[] }>("/catalog/categories"),
};

export const cartApi = {
  get: () => api<CartResponse>("/cart"),
  addItem: (data: { productId: string; quantity?: number; schoolId?: string; studentId?: string }) =>
    api<CartResponse>("/cart/items", { method: "POST", body: data }),
  updateItem: (itemId: string, quantity: number) =>
    api<CartResponse>(`/cart/items/${itemId}`, { method: "PATCH", body: { quantity } }),
  checkout: (data: {
    studentId: string;
    schoolId: string;
    notes?: string;
    paymentMethod?: "WALLET" | "MPESA" | "CARD" | "BANK";
    phone?: string;
  }) =>
    api<{
      status: "PAID" | "PENDING_APPROVAL" | "PENDING_PAYMENT";
      order?: {
        id: string;
        orderNumber: string;
        totalMinor: number;
        status: string;
        vendorId?: string | null;
      };
      orders?: Array<{
        id: string;
        orderNumber: string;
        totalMinor: number;
        status: string;
        vendorId?: string | null;
      }>;
      payment?: {
        id: string;
        status: string;
        method: string;
        provider: string;
        providerRef: string | null;
        amountMinor: number;
      };
      spendRequestId?: string;
      amountMinor?: number;
      message?: string;
      instructions?: string;
      requiresConfirmation?: boolean;
    }>("/cart/checkout", { method: "POST", body: data }),
};

export interface DeliveryPartnerSummary {
  id: string;
  status: string;
  county: string;
  town: string;
  serviceTowns: string;
  vehicleTypes: string[];
  primaryVehicleType?: string | null;
  vehiclePlateNumber?: string | null;
  owner: { id: string; firstName: string; lastName: string; email: string | null; phoneE164: string | null };
}

export interface SchoolDeliveryPartnerRow {
  id: string;
  approved: boolean;
  deliveryPartner: DeliveryPartnerSummary;
}

export type SchoolOpsSettings = {
  id: string;
  name: string;
  collectionPinRequired: boolean;
  deliveryNotes: string | null;
  windows: Array<{
    id: string;
    name: string;
    startTime: string;
    endTime: string;
    daysOfWeek: number[];
    active: boolean;
  }>;
};

export const schoolAdminApi = {
  students: (schoolId: string) => api<{ students: unknown[] }>(`/schools/${schoolId}/students`),
  createStudent: (
    schoolId: string,
    data: {
      studentNumber: string;
      firstName: string;
      middleName?: string;
      lastName: string;
      preferredName?: string;
      grade: string;
      className?: string;
      boardingStatus: "BOARDING" | "DAY";
      collectionPin?: string;
    },
  ) => api(`/schools/${schoolId}/students`, { method: "POST", body: data }),
  resetStudentPin: (schoolId: string, studentId: string, collectionPin: string) =>
    api<{ id: string; ok: true }>(`/schools/${schoolId}/students/${studentId}/reset-pin`, {
      method: "POST",
      body: { collectionPin },
    }),
  settings: (schoolId: string) => api<SchoolOpsSettings>(`/schools/${schoolId}/settings`),
  updateSettings: (
    schoolId: string,
    data: { deliveryNotes?: string | null; collectionPinRequired?: boolean },
  ) => api<SchoolOpsSettings>(`/schools/${schoolId}/settings`, { method: "PATCH", body: data }),
  putDeliveryWindows: (
    schoolId: string,
    windows: Array<{
      name: string;
      startTime: string;
      endTime: string;
      daysOfWeek: number[];
      active: boolean;
    }>,
  ) =>
    api<SchoolOpsSettings>(`/schools/${schoolId}/delivery-windows`, {
      method: "PUT",
      body: { windows },
    }),
  pendingLinks: (schoolId: string) => api<{ links: unknown[] }>(`/schools/${schoolId}/parent-links/pending`),
  approveLink: (schoolId: string, linkId: string) =>
    api(`/schools/${schoolId}/parent-links/${linkId}/approve`, { method: "POST" }),
  rejectLink: (schoolId: string, linkId: string, reason?: string) =>
    api(`/schools/${schoolId}/parent-links/${linkId}/reject`, { method: "POST", body: { reason } }),
  catalogVendors: (schoolId: string) => api<{ vendors: unknown[] }>(`/schools/${schoolId}/catalog/vendors`),
  availableVendors: (schoolId: string) =>
    api<{ vendors: Vendor[] }>(`/schools/${schoolId}/catalog/vendors/available`),
  catalogProducts: (schoolId: string) => api<{ products: unknown[] }>(`/schools/${schoolId}/catalog/products`),
  approveVendor: (schoolId: string, vendorId: string, approved: boolean) =>
    api(`/schools/${schoolId}/catalog/vendors/${vendorId}`, { method: "POST", body: { approved } }),
  approveProduct: (schoolId: string, productId: string, approved: boolean) =>
    api(`/schools/${schoolId}/catalog/products/${productId}`, { method: "POST", body: { approved } }),
  deliveryPartners: (schoolId: string) =>
    api<{ partners: SchoolDeliveryPartnerRow[] }>(`/orders/school/${schoolId}/delivery-partners`),
  availableDeliveryPartners: (schoolId: string) =>
    api<{ partners: DeliveryPartnerSummary[] }>(`/orders/school/${schoolId}/delivery-partners/available`),
  approveDeliveryPartner: (schoolId: string, partnerId: string, approved: boolean) =>
    api(`/orders/school/${schoolId}/delivery-partners/${partnerId}`, { method: "POST", body: { approved } }),
  assignDeliveryPartner: (schoolId: string, partnerId: string) =>
    api<{ id: string; batchNumber: string; orderCount: number }>(
      `/orders/school/${schoolId}/delivery-partners/${partnerId}/assign`,
      { method: "POST" },
    ),
  activities: (schoolId: string) => api<{ activities: unknown[] }>(`/schools/${schoolId}/activities`),
  createActivity: (schoolId: string, data: Record<string, unknown>) =>
    api(`/schools/${schoolId}/activities`, { method: "POST", body: data }),
  updateActivity: (schoolId: string, activityId: string, data: Record<string, unknown>) =>
    api(`/schools/${schoolId}/activities/${activityId}`, { method: "PATCH", body: data }),
};

export const vendorApi = {
  me: () =>
    api<
      Vendor & {
        status: string;
        description?: string | null;
        payoutMpesaPhone?: string | null;
        payoutBankName?: string | null;
        payoutAccountName?: string | null;
        payoutAccountNumber?: string | null;
      }
    >("/vendors/me"),
  getPayout: () =>
    api<{
      id: string;
      name: string;
      payoutMpesaPhone: string | null;
      payoutBankName: string | null;
      payoutAccountName: string | null;
      payoutAccountNumber: string | null;
    }>("/vendors/me/payout"),
  updatePayout: (data: {
    payoutMpesaPhone?: string | null;
    payoutBankName?: string | null;
    payoutAccountName?: string | null;
    payoutAccountNumber?: string | null;
  }) =>
    api<{
      id: string;
      payoutMpesaPhone: string | null;
      payoutBankName: string | null;
      payoutAccountName: string | null;
      payoutAccountNumber: string | null;
    }>("/vendors/me/payout", { method: "PATCH", body: data }),
  products: () => api<{ products: Product[] }>("/vendors/me/products"),
  createProduct: (data: Record<string, unknown>) =>
    api<Product>("/vendors/me/products", { method: "POST", body: data }),
  updateProduct: (id: string, data: Record<string, unknown>) =>
    api<Product>(`/vendors/me/products/${id}`, { method: "PATCH", body: data }),
  uploadImage: async (file: File) => {
    const token = getAccessToken();
    const url = `${API_URL}/vendors/me/products/images`;
    const body = new FormData();
    body.append("file", file);
    let res: Response;
    try {
      res = await fetch(url, {
        method: "POST",
        credentials: "include",
        headers: {
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body,
      });
    } catch {
      throw new ApiError(0, `Cannot reach API at ${API_URL} to upload image.`, "NETWORK_ERROR");
    }
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new ApiError(res.status, data.message ?? "Upload failed", data.error, data.details);
    }
    return data as { url: string; filename: string; size: number; mimetype: string };
  },
};

export interface StudentProfile {
  id: string;
  studentNumber: string;
  firstName: string;
  lastName: string;
  preferredName?: string | null;
  grade: string;
  className?: string | null;
  boardingStatus: string;
  status: string;
  school: { id: string; name: string; town: string };
}

export interface StudentWallet {
  studentId: string;
  balanceMinor: number;
  currency: string;
  rules: Array<{
    id: string;
    category: string;
    period: string;
    limitMinor: number;
    requiresApproval: boolean;
  }>;
  transactions: Array<{
    id: string;
    type: string;
    amountMinor: number;
    balanceAfterMinor: number;
    description: string | null;
    createdAt: string;
  }>;
}

export interface StudentCollection {
  id: string;
  orderNumber: string;
  status: string;
  totalMinor: number;
  currency: string;
  deliveryDate: string | null;
  vendor: { id: string; name: string } | null;
  items: Array<{ id: string; productName: string; quantity: number; totalMinor: number }>;
  canCollect: boolean;
  updatedAt: string;
}

export const studentsApi = {
  activate: (data: {
    schoolId: string;
    studentNumber: string;
    collectionPin: string;
    email?: string;
    phone?: string;
    password: string;
  }) =>
    api<{ success: boolean; userId: string; studentId: string; message: string }>("/students/activate", {
      method: "POST",
      body: data,
    }),
  me: () => api<StudentProfile>("/students/me"),
  wallet: () => api<StudentWallet>("/students/me/wallet"),
  collections: () => api<{ collections: StudentCollection[] }>("/students/me/collections"),
  confirmCollection: (data: { orderId: string; collectionPin?: string; qrToken?: string }) =>
    api<{ id: string; orderNumber: string; status: string }>("/students/me/collections/confirm", {
      method: "POST",
      body: data,
    }),
  collectionQr: () => api<{ studentId: string; qrToken: string }>("/students/me/collection-qr"),
  activities: () =>
    api<{
      activities: Array<{
        id: string;
        title: string;
        description: string | null;
        category: string;
        location: string | null;
        startsAt: string;
        endsAt: string | null;
        feeMinor: number;
        registration: { id: string; status: string; paidMinor: number; confirmedAt: string | null } | null;
      }>;
    }>("/students/me/activities"),
  registerActivity: (activityId: string) =>
    api<{ id: string; status: string }>(`/students/me/activities/${activityId}/register`, {
      method: "POST",
    }),
  requests: () =>
    api<{
      requests: Array<{
        id: string;
        quantity: number;
        note: string | null;
        status: string;
        createdAt: string;
        product: { id: string; name: string; priceMinor: number; vendor: { id: string; name: string } };
      }>;
    }>("/students/me/requests"),
  createRequest: (data: { productId: string; quantity?: number; note?: string }) =>
    api<{ id: string; status: string }>("/students/me/requests", { method: "POST", body: data }),
  checkout: (data: { productId: string; quantity?: number; notes?: string }) =>
    api<{
      status: "PAID" | "PENDING_APPROVAL";
      order?: { id: string; orderNumber: string; totalMinor: number; status: string };
      spendRequestId?: string;
      amountMinor?: number;
      message?: string;
    }>("/students/me/checkout", { method: "POST", body: data }),
};

export const parentRequestsApi = {
  list: () =>
    api<{
      requests: Array<{
        id: string;
        quantity: number;
        note: string | null;
        status: string;
        createdAt: string;
        student: {
          id: string;
          firstName: string;
          lastName: string;
          studentNumber: string;
          schoolId: string;
          school: { id: string; name: string };
        };
        product: { id: string; name: string; priceMinor: number; vendor: { id: string; name: string } };
      }>;
    }>("/parents/requests"),
  review: (data: { requestId: string; action: "APPROVE" | "REJECT" }) =>
    api<{ id: string; status: string }>("/parents/requests/review", { method: "POST", body: data }),
};

export interface ParentActivitiesResponse {
  children: Array<{
    id: string;
    firstName: string;
    lastName: string;
    schoolId: string;
    school: { id: string; name: string };
  }>;
  activities: Array<{
    id: string;
    title: string;
    description: string | null;
    category: string;
    location: string | null;
    startsAt: string;
    endsAt: string | null;
    feeMinor: number;
    capacity: number | null;
    registrationCount: number;
    school: { id: string; name: string };
    myRegistrations: Array<{
      id: string;
      studentId: string;
      status: string;
      paidMinor: number;
      confirmedAt: string | null;
    }>;
  }>;
}

export interface OrderTimelineEntry {
  id: string;
  fromStatus: string | null;
  toStatus: string;
  note: string | null;
  createdAt: string;
}

export interface OrderLine {
  id: string;
  productName: string;
  quantity: number;
  totalMinor: number;
}

export interface ParentOrder {
  id: string;
  orderNumber: string;
  status: string;
  totalMinor: number;
  createdAt: string;
  updatedAt: string;
  refundedMinor: number;
  canCancel: boolean;
  items: OrderLine[];
  vendor: { id: string; name: string } | null;
  school: { id: string; name: string; town: string };
  student: { id: string; firstName: string; lastName: string; studentNumber: string; grade: string };
  statusHistory: OrderTimelineEntry[];
  payments: Array<{ id: string; method: string; status: string; provider: string }>;
  deliveryBatch: { batchNumber: string; status: string; pickedUpAt: string | null; deliveredAt: string | null } | null;
}

export interface VendorOrder {
  id: string;
  orderNumber: string;
  status: string;
  totalMinor: number;
  createdAt: string;
  notes: string | null;
  items: OrderLine[];
  school: { id: string; name: string; town: string };
  student: { firstName: string; lastName: string; studentNumber: string; grade: string };
}

export interface SchoolOrder {
  id: string;
  orderNumber: string;
  status: string;
  totalMinor: number;
  updatedAt: string;
  uncollected?: boolean;
  items?: OrderLine[];
  vendor: { id: string; name: string; contactPhone?: string | null; contactPersonName?: string | null; contactPersonPhone?: string | null } | null;
  student: { id: string; firstName: string; middleName?: string | null; lastName: string; studentNumber: string; grade: string };
  deliveryBatch?: {
    batchNumber: string;
    status: string;
    pickedUpAt?: string | null;
    deliveredAt?: string | null;
    deliveryPartner: {
      primaryVehicleType?: string | null;
      vehiclePlateNumber?: string | null;
      vehicleTypes?: string[];
      owner: { firstName: string; lastName: string; phoneE164: string | null };
    } | null;
  } | null;
}

export interface DriverJob {
  school: { id: string; name: string; town: string; county: string };
  orderCount: number;
  pickups: Array<{ id: string; name: string; town: string | null; addressLine: string | null; contactPhone: string | null }>;
}

export interface DriverBatch {
  id: string;
  batchNumber: string;
  status: string;
  orderCount: number;
  pickedUpAt: string | null;
  deliveredAt: string | null;
  createdAt: string;
  school: { id: string; name: string; town: string; county: string; addressLine: string | null };
  orders: Array<{
    id: string;
    orderNumber: string;
    status: string;
    vendor: { id: string; name: string; town: string | null; addressLine: string | null; contactPhone: string | null } | null;
    items: Array<{ productName: string; quantity: number }>;
  }>;
}

export interface AppNotification {
  id: string;
  title: string;
  body: string;
  read: boolean;
  createdAt: string;
}

export const notificationsApi = {
  list: () => api<{ notifications: AppNotification[]; unread: number }>("/notifications"),
  readAll: () => api<{ success: boolean }>("/notifications/read-all", { method: "POST" }),
  read: (id: string) => api<{ success: boolean }>(`/notifications/${id}/read`, { method: "POST" }),
};

export const ordersApi = {
  mine: () => api<{ orders: ParentOrder[] }>("/orders/mine"),
  cancelMine: (id: string) =>
    api<{ status: string; refundedMinor: number }>(`/orders/mine/${id}/cancel`, { method: "POST" }),
  vendor: (view: "active" | "history" = "active") =>
    api<{ orders: VendorOrder[] }>(`/orders/vendor?view=${view}`),
  vendorSetStatus: (id: string, status: "VENDOR_ACCEPTED" | "PREPARING" | "READY_FOR_DISPATCH") =>
    api<{ id: string; status: string }>(`/orders/vendor/${id}/status`, { method: "POST", body: { status } }),
  vendorReject: (id: string, reason: string) =>
    api<{ amountMinor: number }>(`/orders/vendor/${id}/reject`, { method: "POST", body: { reason } }),
  school: (schoolId: string) =>
    api<{
      incoming: SchoolOrder[];
      received: SchoolOrder[];
      ready: SchoolOrder[];
      recentlyCollected: SchoolOrder[];
    }>(`/orders/school/${schoolId}`),
  schoolReceive: (schoolId: string, orderIds: string[]) =>
    api<{ moved: string[] }>(`/orders/school/${schoolId}/receive`, { method: "POST", body: { orderIds } }),
  schoolReady: (schoolId: string, orderIds: string[]) =>
    api<{ moved: string[] }>(`/orders/school/${schoolId}/ready`, { method: "POST", body: { orderIds } }),
  schoolHandover: (
    schoolId: string,
    orderId: string,
    creds: { collectionPin?: string; qrToken?: string },
  ) =>
    api<{ id: string; status: string }>(`/orders/school/${schoolId}/handover/${orderId}`, {
      method: "POST",
      body: creds,
    }),
  driverMe: () =>
    api<{
      id: string;
      status: string;
      town: string;
      county: string;
      serviceTowns: string;
      primaryVehicleType?: string | null;
      vehiclePlateNumber?: string | null;
      vehicleTypes?: string[];
      owner: { firstName: string; lastName: string; phoneE164: string | null };
    }>("/orders/driver/me"),
  driverJobs: () => api<{ jobs: DriverJob[] }>("/orders/driver/jobs"),
  driverAccept: (schoolId: string) =>
    api<{ id: string; batchNumber: string; orderCount: number }>("/orders/driver/jobs/accept", {
      method: "POST",
      body: { schoolId },
    }),
  driverBatches: () => api<{ batches: DriverBatch[] }>("/orders/driver/batches"),
  driverPickup: (id: string) => api<{ id: string; status: string }>(`/orders/driver/batches/${id}/pickup`, { method: "POST" }),
  driverDeliver: (
    id: string,
    data: {
      recipientName: string;
      notes?: string;
      latitude?: number;
      longitude?: number;
      photoUrl?: string;
    },
  ) => api<{ id: string; status: string }>(`/orders/driver/batches/${id}/deliver`, { method: "POST", body: data }),
  driverFail: (id: string, reason: string) =>
    api<{ id: string; status: string }>(`/orders/driver/batches/${id}/fail`, { method: "POST", body: { reason } }),
};

export interface AdminOrder {
  id: string;
  orderNumber: string;
  status: string;
  totalMinor: number;
  createdAt: string;
  vendor: { id: string; name: string } | null;
  school: { id: string; name: string };
  student: { firstName: string; lastName: string };
  payments: Array<{ method: string; status: string; provider: string }>;
}

export interface AdminPayment {
  id: string;
  purpose: string;
  method: string;
  status: string;
  amountMinor: number;
  provider: string;
  providerRef: string | null;
  phoneE164: string | null;
  metadata: { receipt?: string; needsReview?: boolean; reviewReason?: string; failureReason?: string; completedVia?: string };
  createdAt: string;
  order: { id: string; orderNumber: string; status: string } | null;
}

export interface AdminDeliveryPartner {
  id: string;
  status: string;
  county: string;
  town: string;
  serviceTowns: string;
  vehicleTypes: string[];
  primaryVehicleType?: string | null;
  vehiclePlateNumber?: string | null;
  logbookFileName?: string | null;
  createdAt: string;
  owner: { id: string; firstName: string; lastName: string; email: string | null; phoneE164: string | null };
  _count: { batches: number };
}

export const adminOpsApi = {
  orders: (params: { status?: string; q?: string } = {}) => {
    const qs = new URLSearchParams();
    if (params.status) qs.set("status", params.status);
    if (params.q) qs.set("q", params.q);
    return api<{ orders: AdminOrder[] }>(`/admin/orders?${qs}`);
  },
  refund: (
    id: string,
    data: { amountMinor?: number; reason: string; destination?: "WALLET" | "ORIGINAL_RAIL" },
  ) =>
    api<{
      amountMinor: number;
      full: boolean;
      refundedTotalMinor: number;
      destination?: string;
      railMessage?: string;
      walletBalanceMinor?: number;
    }>(`/admin/orders/${id}/refund`, {
      method: "POST",
      body: data,
    }),
  stats: () =>
    api<{
      schools: number;
      activeUsers: number;
      auditEvents: number;
      orders: number;
      paidLast24h: number;
      pendingPayments: number;
      failedPayments24h: number;
      paymentsNeedingReview: number;
      readyForCollection: number;
    }>("/admin/stats"),
  analytics: (range: "7d" | "30d" = "30d") =>
    api<{
      range: "7d" | "30d";
      from: string;
      to: string;
      kpis: {
        ordersCreated: number;
        gmvPaidMinor: number;
        paymentsSucceededMinor: number;
        paymentSuccessRate: number | null;
        collectedCount: number;
      };
      daily: Array<{
        date: string;
        ordersCreated: number;
        paymentsSucceeded: number;
        paymentsFailed: number;
        gmvPaidMinor: number;
      }>;
      funnel: Array<{ key: string; label: string; count: number }>;
      paymentMix: Array<{ method: string; count: number; amountMinor: number }>;
      topSchools: Array<{ id: string; name: string; orderCount: number; gmvMinor: number }>;
      topVendors: Array<{ id: string; name: string; orderCount: number; gmvMinor: number }>;
    }>(`/admin/analytics?range=${range}`),
  payments: (params: { status?: string; needsReview?: boolean } = {}) => {
    const qs = new URLSearchParams();
    if (params.status) qs.set("status", params.status);
    if (params.needsReview) qs.set("needsReview", "true");
    return api<{ payments: AdminPayment[] }>(`/admin/payments?${qs}`);
  },
  reconcile: () =>
    api<{ checked: number; succeeded: number; failed: number; stillOpen: number }>("/admin/payments/reconcile", {
      method: "POST",
    }),
  deliveryPartners: () => api<{ partners: AdminDeliveryPartner[] }>("/admin/delivery-partners"),
  logbookBlob: (id: string) => apiBlob(`/admin/delivery-partners/${id}/logbook`),
  setDeliveryPartnerStatus: (id: string, status: "APPROVED" | "REJECTED" | "SUSPENDED" | "PENDING") =>
    api<{ id: string; status: string }>(`/admin/delivery-partners/${id}`, { method: "PATCH", body: { status } }),
};

export interface SupportTicketUser {
  id: string;
  firstName: string;
  lastName: string;
  email: string | null;
  phoneE164: string | null;
}

export interface SupportTicket {
  id: string;
  userId: string;
  category: string;
  priority: string;
  status: string;
  subject: string;
  description: string;
  orderRef: string | null;
  assignedTo: string | null;
  createdAt: string;
  updatedAt: string;
  requester?: SupportTicketUser | null;
  assignee?: SupportTicketUser | null;
  _count?: { messages: number };
  messages?: Array<{
    id: string;
    body: string;
    senderId: string;
    createdAt: string;
    sender?: SupportTicketUser | null;
  }>;
}

export const supportApi = {
  list: (params: { status?: string } = {}) => {
    const qs = new URLSearchParams();
    if (params.status) qs.set("status", params.status);
    return api<{ tickets: SupportTicket[] }>(`/admin/support/tickets?${qs}`);
  },
  get: (id: string) => api<SupportTicket>(`/admin/support/tickets/${id}`),
  create: (data: {
    subject: string;
    description: string;
    category?: string;
    priority?: string;
    orderRef?: string;
    userEmail: string;
  }) => api<SupportTicket>("/admin/support/tickets", { method: "POST", body: data }),
  update: (id: string, data: { status?: string; priority?: string; assignedTo?: string | null }) =>
    api<SupportTicket>(`/admin/support/tickets/${id}`, { method: "PATCH", body: data }),
  addMessage: (id: string, body: string) =>
    api<SupportTicket>(`/admin/support/tickets/${id}/messages`, { method: "POST", body: { body } }),
};

export const activitiesApi = {
  listForParent: () => api<ParentActivitiesResponse>("/parents/activities"),
  register: (data: { activityId: string; studentId: string; notes?: string }) =>
    api<{ id: string; status: string }>("/parents/activities/register", { method: "POST", body: data }),
  confirm: (data: { registrationId: string }) =>
    api<{ id: string; status: string }>("/parents/activities/confirm", { method: "POST", body: data }),
};
