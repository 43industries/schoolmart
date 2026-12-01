import { z } from "zod";
import { normalizeKenyaPhone } from "./phone.js";
import {
  RELATIONSHIPS,
  SCHOOL_TYPES,
  ROLES,
  SCOPE_TYPES,
  VENDOR_STATUSES,
  PRODUCT_STATUSES,
  VENDOR_SELL_CATEGORIES,
  WALLET_RULE_CATEGORIES,
  WALLET_RULE_PERIODS,
  ACTIVITY_CATEGORIES,
  ACTIVITY_STATUSES,
  VEHICLE_TYPES,
  FUNDING_METHODS,
  CHECKOUT_METHODS,
  TICKET_STATUSES,
  TICKET_PRIORITIES,
  TICKET_CATEGORIES,
} from "./enums.js";

export const emailSchema = z.string().email().toLowerCase();

export const passwordSchema = z
  .string()
  .min(8, "Password must be at least 8 characters")
  .max(128)
  .regex(/[A-Z]/, "Password must contain an uppercase letter")
  .regex(/[a-z]/, "Password must contain a lowercase letter")
  .regex(/[0-9]/, "Password must contain a number");

export const phoneSchema = z
  .string()
  .transform((val, ctx) => {
    const normalized = normalizeKenyaPhone(val);
    if (!normalized) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, message: "Invalid Kenyan phone number" });
      return z.NEVER;
    }
    return normalized;
  });

/** Join first/middle/last names, skipping blanks. */
export function formatPersonName(parts: {
  firstName?: string | null;
  middleName?: string | null;
  lastName?: string | null;
}): string {
  return [parts.firstName, parts.middleName, parts.lastName]
    .map((p) => p?.trim())
    .filter(Boolean)
    .join(" ");
}

export const childOnboardingSchema = z.object({
  firstName: z.string().min(1).max(100),
  middleName: z.string().max(100).optional(),
  lastName: z.string().min(1).max(100),
  schoolId: z.string().uuid(),
  /** Admission number — unique with school, not a global DB primary key */
  studentNumber: z.string().min(1).max(50),
  grade: z.string().min(1).max(50),
  classTeacherName: z.string().min(1).max(150),
  relationship: z.enum(RELATIONSHIPS),
});

export const registerSchema = z
  .object({
    email: emailSchema.optional(),
    phone: phoneSchema.optional(),
    password: passwordSchema,
    firstName: z.string().min(1).max(100),
    lastName: z.string().min(1).max(100),
    child: childOnboardingSchema,
  })
  .refine((data) => data.email || data.phone, {
    message: "Email or phone is required",
    path: ["email"],
  });

export const loginSchema = z.object({
  identifier: z.string().min(1),
  password: z.string().min(1),
});

export const updateProfileSchema = z.object({
  firstName: z.string().min(1).max(100).optional(),
  lastName: z.string().min(1).max(100).optional(),
});

export const createSchoolSchema = z.object({
  name: z.string().min(2).max(200),
  slug: z
    .string()
    .min(2)
    .max(100)
    .regex(/^[a-z0-9-]+$/, "Slug must be lowercase alphanumeric with hyphens"),
  type: z.enum(SCHOOL_TYPES),
  county: z.string().min(1).max(100),
  town: z.string().min(1).max(100),
  addressLine: z.string().max(500).optional(),
  boardingSupported: z.boolean().default(false),
  collectionPinRequired: z.boolean().default(true),
});

export const updateSchoolSchema = createSchoolSchema.partial().extend({
  status: z.enum(["PENDING", "ACTIVE", "SUSPENDED"]).optional(),
});

export const createStudentSchema = z.object({
  studentNumber: z.string().min(1).max(50),
  firstName: z.string().min(1).max(100),
  middleName: z.string().max(100).optional(),
  lastName: z.string().min(1).max(100),
  preferredName: z.string().max(100).optional(),
  grade: z.string().min(1).max(50),
  className: z.string().max(50).optional(),
  boardingStatus: z.enum(["BOARDING", "DAY"]),
  collectionPin: z.string().min(4).max(6).optional(),
});

export const linkChildSchema = childOnboardingSchema;

export const createAdminUserSchema = z.object({
  email: emailSchema,
  phone: phoneSchema.optional(),
  password: passwordSchema,
  firstName: z.string().min(1).max(100),
  lastName: z.string().min(1).max(100),
  role: z.enum(ROLES),
  scopeType: z.enum(SCOPE_TYPES),
  scopeId: z.string().uuid().optional(),
});

export const createVendorSchema = z.object({
  name: z.string().min(2).max(200),
  slug: z
    .string()
    .min(2)
    .max(100)
    .regex(/^[a-z0-9-]+$/, "Slug must be lowercase alphanumeric with hyphens"),
  description: z.string().max(2000).optional(),
  contactEmail: emailSchema.optional(),
  contactPhone: phoneSchema.optional(),
});

export const updateVendorSchema = createVendorSchema.partial().extend({
  status: z.enum(VENDOR_STATUSES).optional(),
});

const websiteSchema = z
  .string()
  .max(500)
  .transform((v) => {
    const trimmed = v.trim();
    if (!trimmed) return trimmed;
    return /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
  })
  .pipe(z.string().url("Enter a valid website URL"));

export const registerVendorSchema = z.object({
  businessName: z.string().min(2).max(200),
  firstName: z.string().min(1).max(100),
  lastName: z.string().min(1).max(100),
  /** Business email — emphasised in UI as not a personal email. */
  email: emailSchema,
  phone: phoneSchema,
  businessContactPerson: z.string().min(1).max(150),
  businessContactPhone: phoneSchema,
  website: z.union([websiteSchema, z.literal("")]).optional(),
  password: passwordSchema,
  description: z.string().max(2000).optional(),
  branchNetwork: z.string().min(1).max(2000),
  county: z.string().min(2).max(100),
  town: z.string().min(2).max(100),
  addressLine: z.string().max(300).optional(),
  sellCategories: z.array(z.enum(VENDOR_SELL_CATEGORIES)).min(1, "Select at least one category"),
  acceptVendorTerms: z.literal(true, {
    errorMap: () => ({ message: "You must accept the vendor terms" }),
  }),
  acceptPlatformAgreement: z.literal(true, {
    errorMap: () => ({ message: "You must accept the platform agreement" }),
  }),
});

export const createCategorySchema = z.object({
  name: z.string().min(1).max(100),
  slug: z
    .string()
    .min(1)
    .max(100)
    .regex(/^[a-z0-9-]+$/),
  description: z.string().max(500).optional(),
  parentId: z.string().uuid().optional(),
  sortOrder: z.number().int().default(0),
});

export const createProductSchema = z.object({
  vendorId: z.string().uuid(),
  categoryId: z.string().uuid().optional(),
  name: z.string().min(1).max(200),
  slug: z
    .string()
    .min(1)
    .max(100)
    .regex(/^[a-z0-9-]+$/),
  description: z.string().max(5000).optional(),
  priceMinor: z.number().int().positive(),
  status: z.enum(PRODUCT_STATUSES).default("DRAFT"),
  availableQty: z.number().int().min(0).default(0),
  lowStockThreshold: z.number().int().min(0).default(5),
  images: z
    .array(
      z
        .string()
        .max(2000)
        .refine(
          (v) =>
            /^https?:\/\//i.test(v) ||
            v.startsWith("/api/v1/uploads/") ||
            v.startsWith("data:image/"),
          { message: "Invalid image URL" },
        ),
    )
    .max(10)
    .default([]),
});

export const updateProductSchema = createProductSchema.partial().omit({ vendorId: true });

/** Vendor self-serve create — vendorId comes from JWT scope */
export const vendorCreateProductSchema = createProductSchema.omit({ vendorId: true });
export const vendorUpdateProductSchema = vendorCreateProductSchema.partial();

export const checkoutCartSchema = z.object({
  studentId: z.string().uuid(),
  schoolId: z.string().uuid(),
  notes: z.string().max(500).optional(),
  paymentMethod: z.enum(CHECKOUT_METHODS).default("WALLET"),
  phone: phoneSchema.optional(),
});

export const studentProductRequestSchema = z.object({
  productId: z.string().uuid(),
  quantity: z.number().int().min(1).max(99).default(1),
  note: z.string().max(500).optional(),
});

export const reviewStudentRequestSchema = z.object({
  requestId: z.string().uuid(),
  action: z.enum(["APPROVE", "REJECT"]),
});

export const approveWalletSpendSchema = z.object({
  spendRequestId: z.string().uuid(),
  action: z.enum(["APPROVE", "REJECT"]),
});

export const catalogSearchSchema = z.object({
  schoolId: z.string().uuid(),
  q: z.string().max(200).optional(),
  categoryId: z.string().uuid().optional(),
  vendorId: z.string().uuid().optional(),
  minPrice: z.coerce.number().int().optional(),
  maxPrice: z.coerce.number().int().optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(50).default(20),
});

export const addCartItemSchema = z.object({
  productId: z.string().uuid(),
  quantity: z.number().int().min(1).max(99).default(1),
  schoolId: z.string().uuid().optional(),
  studentId: z.string().uuid().optional(),
});

export const updateCartItemSchema = z.object({
  quantity: z.number().int().min(0).max(99),
});

export const fundWalletSchema = z.object({
  studentId: z.string().uuid(),
  /** Amount in minor units (cents). e.g. 100000 = KSh 1,000 */
  amountMinor: z.number().int().positive().max(50_000_000),
  method: z.enum(FUNDING_METHODS).default("MPESA"),
  phone: phoneSchema.optional(),
});

export const completePaymentSchema = z.object({
  providerRef: z.string().min(1).max(200),
  status: z.enum(["SUCCEEDED", "FAILED"]).default("SUCCEEDED"),
});

export const updateVendorPayoutDestinationSchema = z.object({
  payoutMpesaPhone: z.union([phoneSchema, z.literal(""), z.null()]).optional(),
  payoutBankName: z.union([z.string().max(120), z.literal(""), z.null()]).optional(),
  payoutAccountName: z.union([z.string().max(120), z.literal(""), z.null()]).optional(),
  payoutAccountNumber: z.union([z.string().max(64), z.literal(""), z.null()]).optional(),
});

export const settleVendorPayoutSchema = z.object({
  vendorId: z.string().uuid(),
  orderIds: z.array(z.string().uuid()).min(1),
  providerRef: z.string().max(120).optional(),
  notes: z.string().max(1000).optional(),
});

export const studentCheckoutSchema = z.object({
  productId: z.string().uuid(),
  quantity: z.number().int().min(1).max(99).default(1),
  notes: z.string().max(500).optional(),
});

export const upsertWalletRuleSchema = z.object({
  studentId: z.string().uuid(),
  category: z.enum(WALLET_RULE_CATEGORIES),
  period: z.enum(WALLET_RULE_PERIODS),
  limitMinor: z.number().int().positive().max(50_000_000),
  requiresApproval: z.boolean().default(false),
});

export const activateStudentSchema = z
  .object({
    schoolId: z.string().uuid(),
    studentNumber: z.string().min(1).max(50),
    collectionPin: z.string().min(4).max(6),
    email: emailSchema.optional(),
    phone: phoneSchema.optional(),
    password: passwordSchema,
  })
  .refine((data) => data.email || data.phone, {
    message: "Email or phone is required",
    path: ["email"],
  });

export const confirmCollectionSchema = z
  .object({
    orderId: z.string().uuid(),
    collectionPin: z.string().min(4).max(6).optional(),
    qrToken: z.string().min(10).max(500).optional(),
  })
  .refine((d) => Boolean(d.collectionPin || d.qrToken), {
    message: "Provide a collection PIN or QR token",
    path: ["collectionPin"],
  });

export const schoolSettingsUpdateSchema = z.object({
  deliveryNotes: z.string().max(2000).nullable().optional(),
  collectionPinRequired: z.boolean().optional(),
});

export const deliveryWindowSchema = z.object({
  id: z.string().uuid().optional(),
  name: z.string().min(1).max(100),
  startTime: z.string().regex(/^\d{2}:\d{2}$/, "Use HH:MM"),
  endTime: z.string().regex(/^\d{2}:\d{2}$/, "Use HH:MM"),
  daysOfWeek: z.array(z.number().int().min(0).max(6)).min(1).max(7).default([1, 2, 3, 4, 5]),
  active: z.boolean().default(true),
});

export const putDeliveryWindowsSchema = z.object({
  windows: z.array(deliveryWindowSchema).max(14),
});

export const resetStudentPinSchema = z.object({
  collectionPin: z.string().min(4).max(6),
});

export const schoolDeskHandoverSchema = z
  .object({
    collectionPin: z.string().min(4).max(6).optional(),
    qrToken: z.string().min(10).max(500).optional(),
  })
  .refine((d) => Boolean(d.collectionPin || d.qrToken), {
    message: "Provide a collection PIN or QR token",
    path: ["collectionPin"],
  });

export const createActivitySchema = z.object({
  title: z.string().min(2).max(200),
  description: z.string().max(5000).optional(),
  category: z.enum(ACTIVITY_CATEGORIES).default("FUNKIES"),
  location: z.string().max(200).optional(),
  startsAt: z.coerce.date(),
  endsAt: z.coerce.date().optional(),
  feeMinor: z.number().int().min(0).max(50_000_000).default(0),
  capacity: z.number().int().positive().max(10000).optional(),
  status: z.enum(ACTIVITY_STATUSES).default("DRAFT"),
});

export const updateActivitySchema = createActivitySchema.partial();

export const registerActivitySchema = z.object({
  activityId: z.string().uuid(),
  studentId: z.string().uuid(),
  notes: z.string().max(500).optional(),
});

export const confirmActivityRegistrationSchema = z.object({
  registrationId: z.string().uuid(),
});

/** Normalise a Kenyan vehicle plate: uppercase, collapse whitespace. */
export function normalizeVehiclePlate(value: string): string {
  return value.trim().toUpperCase().replace(/\s+/g, " ");
}

export const vehiclePlateSchema = z
  .string()
  .transform((v) => normalizeVehiclePlate(v))
  .pipe(
    z
      .string()
      .min(5, "Enter the vehicle registration / plate number")
      .max(20)
      .regex(/^[A-Z0-9][A-Z0-9 -]*$/, "Plate number may only contain letters, numbers, spaces and hyphens"),
  );

export const registerDeliveryPartnerSchema = z
  .object({
    firstName: z.string().min(1).max(100),
    lastName: z.string().min(1).max(100),
    email: emailSchema,
    phone: phoneSchema,
    password: passwordSchema,
    county: z.string().min(2).max(100),
    town: z.string().min(2).max(100),
    serviceTowns: z.string().min(2).max(2000),
    vehicleTypes: z.array(z.enum(VEHICLE_TYPES)).min(1, "Select at least one vehicle type"),
    primaryVehicleType: z.enum(VEHICLE_TYPES),
    vehiclePlateNumber: vehiclePlateSchema,
    acceptTerms: z.literal(true, {
      errorMap: () => ({ message: "You must accept the delivery partner terms" }),
    }),
  })
  .refine((data) => data.vehicleTypes.includes(data.primaryVehicleType), {
    message: "Primary vehicle type must be one of the selected vehicle types",
    path: ["primaryVehicleType"],
  });

export type RegisterInput = z.infer<typeof registerSchema>;
export type LoginInput = z.infer<typeof loginSchema>;
export type UpdateProfileInput = z.infer<typeof updateProfileSchema>;
export type CreateSchoolInput = z.infer<typeof createSchoolSchema>;
export type UpdateSchoolInput = z.infer<typeof updateSchoolSchema>;
export type CreateStudentInput = z.infer<typeof createStudentSchema>;
export type LinkChildInput = z.infer<typeof linkChildSchema>;
export type CreateAdminUserInput = z.infer<typeof createAdminUserSchema>;
export type CreateVendorInput = z.infer<typeof createVendorSchema>;
export type UpdateVendorInput = z.infer<typeof updateVendorSchema>;
export type RegisterVendorInput = z.infer<typeof registerVendorSchema>;
export type CreateCategoryInput = z.infer<typeof createCategorySchema>;
export type CreateProductInput = z.infer<typeof createProductSchema>;
export type UpdateProductInput = z.infer<typeof updateProductSchema>;
export type VendorCreateProductInput = z.infer<typeof vendorCreateProductSchema>;
export type VendorUpdateProductInput = z.infer<typeof vendorUpdateProductSchema>;
export type CatalogSearchInput = z.infer<typeof catalogSearchSchema>;
export type AddCartItemInput = z.infer<typeof addCartItemSchema>;
export type UpdateCartItemInput = z.infer<typeof updateCartItemSchema>;
export type CheckoutCartInput = z.infer<typeof checkoutCartSchema>;
export type StudentProductRequestInput = z.infer<typeof studentProductRequestSchema>;
export type ReviewStudentRequestInput = z.infer<typeof reviewStudentRequestSchema>;
export type ApproveWalletSpendInput = z.infer<typeof approveWalletSpendSchema>;
export type FundWalletInput = z.infer<typeof fundWalletSchema>;
export type CompletePaymentInput = z.infer<typeof completePaymentSchema>;
export type UpdateVendorPayoutDestinationInput = z.infer<typeof updateVendorPayoutDestinationSchema>;
export type SettleVendorPayoutInput = z.infer<typeof settleVendorPayoutSchema>;

export const createSupportTicketSchema = z.object({
  subject: z.string().min(3).max(200),
  description: z.string().min(10).max(4000),
  category: z.enum(TICKET_CATEGORIES).default("OTHER"),
  priority: z.enum(TICKET_PRIORITIES).default("MEDIUM"),
  orderRef: z.string().max(50).optional(),
  /** Staff-only: create on behalf of a user (defaults to actor for parent self-serve). */
  userEmail: emailSchema.optional(),
});

export const updateSupportTicketSchema = z.object({
  status: z.enum(TICKET_STATUSES).optional(),
  priority: z.enum(TICKET_PRIORITIES).optional(),
  assignedTo: z.union([z.string().uuid(), z.null()]).optional(),
});

export const addSupportMessageSchema = z.object({
  body: z.string().min(1).max(4000),
});

export type CreateSupportTicketInput = z.infer<typeof createSupportTicketSchema>;
export type UpdateSupportTicketInput = z.infer<typeof updateSupportTicketSchema>;
export type AddSupportMessageInput = z.infer<typeof addSupportMessageSchema>;
export type StudentCheckoutInput = z.infer<typeof studentCheckoutSchema>;
export type UpsertWalletRuleInput = z.infer<typeof upsertWalletRuleSchema>;
export type ActivateStudentInput = z.infer<typeof activateStudentSchema>;
export type ConfirmCollectionInput = z.infer<typeof confirmCollectionSchema>;
export type SchoolSettingsUpdateInput = z.infer<typeof schoolSettingsUpdateSchema>;
export type PutDeliveryWindowsInput = z.infer<typeof putDeliveryWindowsSchema>;
export type ResetStudentPinInput = z.infer<typeof resetStudentPinSchema>;
export type SchoolDeskHandoverInput = z.infer<typeof schoolDeskHandoverSchema>;
export type CreateActivityInput = z.infer<typeof createActivitySchema>;
export type UpdateActivityInput = z.infer<typeof updateActivitySchema>;
export type RegisterActivityInput = z.infer<typeof registerActivitySchema>;
export type ConfirmActivityRegistrationInput = z.infer<typeof confirmActivityRegistrationSchema>;
export type RegisterDeliveryPartnerInput = z.infer<typeof registerDeliveryPartnerSchema>;
