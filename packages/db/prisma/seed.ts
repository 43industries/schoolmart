import { PrismaClient, Role, ScopeType, UserStatus, SchoolStatus, LinkStatus, Relationship, VendorStatus, ProductStatus, DeliveryPartnerStatus, OrderStatus, ActivityStatus, TicketStatus, TicketPriority } from "@prisma/client";
import argon2 from "argon2";
import { randomBytes } from "crypto";

const prisma = new PrismaClient();

const DEMO_PASSWORD = process.env.DEMO_PASSWORD ?? "Demo@SchoolMart2026";

async function hashPassword(password: string): Promise<string> {
  // Match apps/api crypto params so demo verifies are fast on small hosts.
  return argon2.hash(password, { type: argon2.argon2id, memoryCost: 19456, timeCost: 2, parallelism: 1 });
}

/** Re-seeding must repair demo logins: reset password, reactivate, re-verify. */
function demoUserRepair(passwordHash: string) {
  return { passwordHash, status: UserStatus.ACTIVE, emailVerifiedAt: new Date(), phoneVerifiedAt: new Date() };
}

async function hashPin(pin: string): Promise<string> {
  return argon2.hash(pin, { type: argon2.argon2id });
}

async function main() {
  console.log("🌱 Seeding SchoolMart demo data...\n");

  const passwordHash = await hashPassword(DEMO_PASSWORD);
  const pinHash = await hashPin("1234");

  // Platform settings
  await prisma.platformSettings.upsert({
    where: { key: "platform_commission_bps" },
    update: {},
    create: { key: "platform_commission_bps", value: 800 },
  });
  await prisma.platformSettings.upsert({
    where: { key: "feature_flags" },
    update: {},
    create: { key: "feature_flags", value: { wallet: false, marketplace: false } },
  });

  // Super Admin
  const superAdmin = await prisma.user.upsert({
    where: { email: "admin@schoolmart.demo" },
    update: demoUserRepair(passwordHash),
    create: {
      email: "admin@schoolmart.demo",
      passwordHash,
      firstName: "[DEMO] Super",
      lastName: "Admin",
      status: UserStatus.ACTIVE,
      emailVerifiedAt: new Date(),
      roles: {
        create: { role: Role.SUPER_ADMIN, scopeType: ScopeType.PLATFORM },
      },
    },
  });
  console.log(`✓ Super Admin: admin@schoolmart.demo`);

  // Finance staff
  await prisma.user.upsert({
    where: { email: "finance@schoolmart.demo" },
    update: demoUserRepair(passwordHash),
    create: {
      email: "finance@schoolmart.demo",
      passwordHash,
      firstName: "[DEMO] Finance",
      lastName: "Staff",
      status: UserStatus.ACTIVE,
      emailVerifiedAt: new Date(),
      roles: {
        create: { role: Role.FINANCE, scopeType: ScopeType.PLATFORM },
      },
    },
  });
  console.log(`✓ Finance: finance@schoolmart.demo`);

  // Support staff
  const supportStaff = await prisma.user.upsert({
    where: { email: "support@schoolmart.demo" },
    update: demoUserRepair(passwordHash),
    create: {
      email: "support@schoolmart.demo",
      passwordHash,
      firstName: "[DEMO] Support",
      lastName: "Staff",
      status: UserStatus.ACTIVE,
      emailVerifiedAt: new Date(),
      roles: {
        create: { role: Role.SUPPORT, scopeType: ScopeType.PLATFORM },
      },
    },
  });
  console.log(`✓ Support: support@schoolmart.demo`);

  // Schools
  const schools = [
    {
      name: "[DEMO] Greenfield Academy",
      slug: "greenfield-academy",
      type: "PRIVATE_SECONDARY" as const,
      county: "Nairobi",
      town: "Karen",
      boardingSupported: true,
    },
    {
      name: "[DEMO] Sunrise Primary School",
      slug: "sunrise-primary",
      type: "PRIVATE_PRIMARY" as const,
      county: "Kiambu",
      town: "Thika",
      boardingSupported: false,
    },
    {
      name: "[DEMO] Coastal Boarding School",
      slug: "coastal-boarding",
      type: "BOARDING" as const,
      county: "Mombasa",
      town: "Nyali",
      boardingSupported: true,
    },
  ];

  const createdSchools = [];
  for (const s of schools) {
    const school = await prisma.school.upsert({
      where: { slug: s.slug },
      update: {},
      create: {
        ...s,
        status: SchoolStatus.ACTIVE,
        addressLine: `${s.town}, ${s.county}`,
        settings: { create: {} },
      },
    });
    createdSchools.push(school);
    console.log(`✓ School: ${school.name}`);
  }

  const [greenfield, sunrise, coastal] = createdSchools;

  // School admins
  const schoolAdmin1 = await prisma.user.upsert({
    where: { email: "admin@greenfield.demo" },
    update: demoUserRepair(passwordHash),
    create: {
      email: "admin@greenfield.demo",
      passwordHash,
      firstName: "[DEMO] Jane",
      lastName: "Mwangi",
      status: UserStatus.ACTIVE,
      emailVerifiedAt: new Date(),
      roles: {
        create: { role: Role.SCHOOL_ADMIN, scopeType: ScopeType.SCHOOL, scopeId: greenfield!.id },
      },
    },
  });

  await prisma.user.upsert({
    where: { email: "admin@sunrise.demo" },
    update: demoUserRepair(passwordHash),
    create: {
      email: "admin@sunrise.demo",
      passwordHash,
      firstName: "[DEMO] Peter",
      lastName: "Ochieng",
      status: UserStatus.ACTIVE,
      emailVerifiedAt: new Date(),
      roles: {
        create: { role: Role.SCHOOL_ADMIN, scopeType: ScopeType.SCHOOL, scopeId: sunrise!.id },
      },
    },
  });
  console.log(`✓ School Admins: admin@greenfield.demo, admin@sunrise.demo`);

  // Parents
  const parentData = [
    { email: "parent1@demo.ke", phone: "+254712345001", firstName: "[DEMO] Mary", lastName: "Kamau" },
    { email: "parent2@demo.ke", phone: "+254712345002", firstName: "[DEMO] John", lastName: "Otieno" },
    { email: "parent3@demo.ke", phone: "+254712345003", firstName: "[DEMO] Grace", lastName: "Wanjiku" },
    { email: "parent4@demo.ke", phone: "+254712345004", firstName: "[DEMO] David", lastName: "Mutua" },
  ];

  const parents = [];
  for (const p of parentData) {
    const parent = await prisma.user.upsert({
      where: { email: p.email },
      update: demoUserRepair(passwordHash),
      create: {
        email: p.email,
        phoneE164: p.phone,
        passwordHash,
        firstName: p.firstName,
        lastName: p.lastName,
        status: UserStatus.ACTIVE,
        emailVerifiedAt: new Date(),
        phoneVerifiedAt: new Date(),
        roles: { create: { role: Role.PARENT, scopeType: ScopeType.PLATFORM } },
        parentProfile: { create: {} },
      },
    });
    parents.push(parent);
  }
  console.log(`✓ Parents: parent1@demo.ke – parent4@demo.ke`);

  // Students
  const studentData = [
    { schoolId: greenfield!.id, number: "GF-2024-001", firstName: "Brian", lastName: "Kamau", grade: "Form 2", boarding: "BOARDING" as const },
    { schoolId: greenfield!.id, number: "GF-2024-002", firstName: "Faith", lastName: "Kamau", grade: "Form 1", boarding: "BOARDING" as const },
    { schoolId: greenfield!.id, number: "GF-2024-003", firstName: "Kevin", lastName: "Otieno", grade: "Form 3", boarding: "DAY" as const },
    { schoolId: sunrise!.id, number: "SR-2024-001", firstName: "Lucy", lastName: "Otieno", grade: "Grade 5", boarding: "DAY" as const },
    { schoolId: sunrise!.id, number: "SR-2024-002", firstName: "James", lastName: "Wanjiku", grade: "Grade 6", boarding: "DAY" as const },
    { schoolId: coastal!.id, number: "CB-2024-001", firstName: "Amina", lastName: "Mutua", grade: "Form 4", boarding: "BOARDING" as const },
    { schoolId: coastal!.id, number: "CB-2024-002", firstName: "Hassan", lastName: "Mutua", grade: "Form 2", boarding: "BOARDING" as const },
    { schoolId: coastal!.id, number: "CB-2024-003", firstName: "Zara", lastName: "Wanjiku", grade: "Form 1", boarding: "BOARDING" as const },
  ];

  const students = [];
  for (const s of studentData) {
    const student = await prisma.student.upsert({
      where: { schoolId_studentNumber: { schoolId: s.schoolId, studentNumber: s.number } },
      update: {},
      create: {
        schoolId: s.schoolId,
        studentNumber: s.number,
        firstName: s.firstName,
        lastName: s.lastName,
        grade: s.grade,
        boardingStatus: s.boarding,
        collectionPinHash: pinHash,
        qrSecret: randomBytes(16).toString("hex"),
      },
    });
    students.push(student);
  }
  console.log(`✓ Students: 8 students across 3 schools`);

  // Parent-student links
  const links = [
    { parentIdx: 0, studentIdx: 0, relationship: Relationship.MOTHER, status: LinkStatus.ACTIVE },
    { parentIdx: 0, studentIdx: 1, relationship: Relationship.MOTHER, status: LinkStatus.ACTIVE },
    { parentIdx: 1, studentIdx: 2, relationship: Relationship.FATHER, status: LinkStatus.ACTIVE },
    { parentIdx: 1, studentIdx: 3, relationship: Relationship.FATHER, status: LinkStatus.ACTIVE },
    { parentIdx: 2, studentIdx: 4, relationship: Relationship.MOTHER, status: LinkStatus.PENDING_SCHOOL_APPROVAL },
    { parentIdx: 3, studentIdx: 5, relationship: Relationship.FATHER, status: LinkStatus.ACTIVE },
    { parentIdx: 3, studentIdx: 6, relationship: Relationship.FATHER, status: LinkStatus.ACTIVE },
    { parentIdx: 2, studentIdx: 7, relationship: Relationship.GUARDIAN, status: LinkStatus.PENDING_SCHOOL_APPROVAL },
  ];

  for (const link of links) {
    const parent = parents[link.parentIdx]!;
    const student = students[link.studentIdx]!;
    await prisma.parentStudentLink.upsert({
      where: { parentUserId_studentId: { parentUserId: parent.id, studentId: student.id } },
      update: {
        status: link.status,
        approvedByUserId: link.status === LinkStatus.ACTIVE ? schoolAdmin1.id : undefined,
        approvedAt: link.status === LinkStatus.ACTIVE ? new Date() : null,
        rejectedReason: null,
      },
      create: {
        parentUserId: parent.id,
        studentId: student.id,
        relationship: link.relationship,
        status: link.status,
        consentedAt: new Date(),
        approvedByUserId: link.status === LinkStatus.ACTIVE ? schoolAdmin1.id : undefined,
        approvedAt: link.status === LinkStatus.ACTIVE ? new Date() : undefined,
      },
    });
  }
  console.log(`✓ Parent-student links: 6 active, 2 pending approval`);

  // Demo activated student login (Brian Kamau — GF-2024-001)
  const brianStudent = students[0]!;
  const studentUser = await prisma.user.upsert({
    where: { email: "student.brian@demo.ke" },
    update: {
      ...demoUserRepair(passwordHash),
      firstName: brianStudent.firstName,
      lastName: brianStudent.lastName,
    },
    create: {
      email: "student.brian@demo.ke",
      phoneE164: "+254712345020",
      passwordHash,
      firstName: brianStudent.firstName,
      lastName: brianStudent.lastName,
      status: UserStatus.ACTIVE,
      emailVerifiedAt: new Date(),
      phoneVerifiedAt: new Date(),
    },
  });
  const studentRole = await prisma.userRole.findFirst({
    where: { userId: studentUser.id, role: Role.STUDENT },
  });
  if (!studentRole) {
    await prisma.userRole.create({
      data: {
        userId: studentUser.id,
        role: Role.STUDENT,
        scopeType: ScopeType.SCHOOL,
        scopeId: brianStudent.schoolId,
      },
    });
  }
  await prisma.student.update({
    where: { id: brianStudent.id },
    data: { userId: studentUser.id },
  });
  await prisma.wallet.upsert({
    where: { studentId: brianStudent.id },
    create: { studentId: brianStudent.id, balanceMinor: 500000, currency: "KES" },
    update: {},
  });
  console.log(`✓ Student login: student.brian@demo.ke (GF-2024-001)`);

  // Published funkies per school so student/parent portals have something to show
  const funkieStarts = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);
  for (const school of createdSchools) {
    const existing = await prisma.schoolActivity.findFirst({
      where: { schoolId: school.id, title: "[DEMO] Weekend Funkie" },
    });
    if (!existing) {
      await prisma.schoolActivity.create({
        data: {
          schoolId: school.id,
          title: "[DEMO] Weekend Funkie",
          description: "Demo published activity — visible to students and parents at this school.",
          category: "FUNKIES",
          location: "School grounds",
          startsAt: funkieStarts,
          feeMinor: 0,
          status: ActivityStatus.PUBLISHED,
          createdByUserId: schoolAdmin1.id,
        },
      });
    } else if (existing.status !== ActivityStatus.PUBLISHED) {
      await prisma.schoolActivity.update({
        where: { id: existing.id },
        data: { status: ActivityStatus.PUBLISHED },
      });
    }
  }
  console.log(`✓ Demo funkies: published for ${createdSchools.length} schools`);

  // Marketplace seed
  const meals = await prisma.category.upsert({
    where: { slug: "meals" },
    update: {},
    create: { name: "Meals", slug: "meals", description: "[DEMO] Hot meals and lunch", sortOrder: 1 },
  });
  const supplies = await prisma.category.upsert({
    where: { slug: "school-supplies" },
    update: {},
    create: { name: "School Supplies", slug: "school-supplies", description: "[DEMO] Stationery and essentials", sortOrder: 2 },
  });
  const care = await prisma.category.upsert({
    where: { slug: "care-packages" },
    update: {},
    create: { name: "Care Packages", slug: "care-packages", description: "[DEMO] Curated packages", sortOrder: 3 },
  });
  console.log(`✓ Categories: meals, school-supplies, care-packages`);

  // Vendor owner accounts (can log in at /login → /vendor)
  const kitchenOwner = await prisma.user.upsert({
    where: { email: "vendor.kitchen@demo.ke" },
    update: demoUserRepair(passwordHash),
    create: {
      email: "vendor.kitchen@demo.ke",
      phoneE164: "+254712345010",
      passwordHash,
      firstName: "[DEMO] Amina",
      lastName: "Kitchen",
      status: UserStatus.ACTIVE,
      emailVerifiedAt: new Date(),
      phoneVerifiedAt: new Date(),
    },
  });
  const stationeryOwner = await prisma.user.upsert({
    where: { email: "vendor.stationery@demo.ke" },
    update: demoUserRepair(passwordHash),
    create: {
      email: "vendor.stationery@demo.ke",
      phoneE164: "+254712345011",
      passwordHash,
      firstName: "[DEMO] Brian",
      lastName: "Stationery",
      status: UserStatus.ACTIVE,
      emailVerifiedAt: new Date(),
      phoneVerifiedAt: new Date(),
    },
  });

  const kitchen = await prisma.vendor.upsert({
    where: { slug: "demo-campus-kitchen" },
    update: {
      ownerUserId: kitchenOwner.id,
      contactEmail: "vendor.kitchen@demo.ke",
      contactPhone: "+254712345010",
      contactPersonName: "[DEMO] Amina Kitchen",
      contactPersonPhone: "+254712345010",
      websiteUrl: "https://campus-kitchen.demo.ke",
      status: VendorStatus.APPROVED,
    },
    create: {
      name: "[DEMO] Campus Kitchen",
      slug: "demo-campus-kitchen",
      description: "School-approved meal vendor",
      contactEmail: "vendor.kitchen@demo.ke",
      contactPhone: "+254712345010",
      contactPersonName: "[DEMO] Amina Kitchen",
      contactPersonPhone: "+254712345010",
      websiteUrl: "https://campus-kitchen.demo.ke",
      ownerUserId: kitchenOwner.id,
      county: "Nairobi",
      town: "Westlands",
      sellCategories: ["MEALS_SNACKS"],
      status: VendorStatus.APPROVED,
    },
  });
  const stationery = await prisma.vendor.upsert({
    where: { slug: "demo-stationery-hub" },
    update: {
      ownerUserId: stationeryOwner.id,
      contactEmail: "vendor.stationery@demo.ke",
      contactPhone: "+254712345011",
      contactPersonName: "[DEMO] Brian Stationery",
      contactPersonPhone: "+254712345011",
      websiteUrl: "https://stationery-hub.demo.ke",
      status: VendorStatus.APPROVED,
    },
    create: {
      name: "[DEMO] Stationery Hub",
      slug: "demo-stationery-hub",
      description: "Exercise books, pens, and supplies",
      contactEmail: "vendor.stationery@demo.ke",
      contactPhone: "+254712345011",
      contactPersonName: "[DEMO] Brian Stationery",
      contactPersonPhone: "+254712345011",
      websiteUrl: "https://stationery-hub.demo.ke",
      ownerUserId: stationeryOwner.id,
      county: "Nairobi",
      town: "CBD",
      sellCategories: ["SCHOOL_SUPPLIES", "EXAM_ESSENTIALS"],
      status: VendorStatus.APPROVED,
    },
  });

  async function ensureVendorRole(userId: string, vendorId: string) {
    const existing = await prisma.userRole.findFirst({
      where: { userId, role: Role.VENDOR },
    });
    if (existing) {
      await prisma.userRole.update({
        where: { id: existing.id },
        data: { scopeType: ScopeType.VENDOR, scopeId: vendorId },
      });
    } else {
      await prisma.userRole.create({
        data: {
          userId,
          role: Role.VENDOR,
          scopeType: ScopeType.VENDOR,
          scopeId: vendorId,
        },
      });
    }
  }

  await ensureVendorRole(kitchenOwner.id, kitchen.id);
  await ensureVendorRole(stationeryOwner.id, stationery.id);
  console.log(`✓ Vendors: Campus Kitchen (vendor.kitchen@demo.ke), Stationery Hub (vendor.stationery@demo.ke)`);

  async function upsertProduct(data: {
    vendorId: string;
    categoryId: string;
    name: string;
    slug: string;
    description: string;
    priceMinor: number;
    qty: number;
  }) {
    const product = await prisma.product.upsert({
      where: { vendorId_slug: { vendorId: data.vendorId, slug: data.slug } },
      update: {},
      create: {
        vendorId: data.vendorId,
        categoryId: data.categoryId,
        name: data.name,
        slug: data.slug,
        description: data.description,
        priceMinor: data.priceMinor,
        status: ProductStatus.ACTIVE,
        inventory: { create: { availableQty: data.qty, lowStockThreshold: 10 } },
      },
    });
    return product;
  }

  const lunch = await upsertProduct({
    vendorId: kitchen.id,
    categoryId: meals.id,
    name: "[DEMO] Chicken Rice Lunch",
    slug: "chicken-rice-lunch",
    description: "Hot lunch with chicken, rice, and vegetables",
    priceMinor: 35000,
    qty: 100,
  });
  const breakfast = await upsertProduct({
    vendorId: kitchen.id,
    categoryId: meals.id,
    name: "[DEMO] Breakfast Bundle",
    slug: "breakfast-bundle",
    description: "Tea, bread, and fruit",
    priceMinor: 20000,
    qty: 80,
  });
  const books = await upsertProduct({
    vendorId: stationery.id,
    categoryId: supplies.id,
    name: "[DEMO] Exercise Book Pack (5)",
    slug: "exercise-book-pack",
    description: "Pack of 5 A4 exercise books",
    priceMinor: 45000,
    qty: 200,
  });
  const examPack = await upsertProduct({
    vendorId: stationery.id,
    categoryId: care.id,
    name: "[DEMO] Exam Survival Package",
    slug: "exam-survival-package",
    description: "Snacks, stationery, and toiletries for exam week",
    priceMinor: 150000,
    qty: 50,
  });
  console.log(`✓ Products: 4 demo products`);

  // Approve vendors + products at Greenfield and Sunrise
  for (const school of [greenfield!, sunrise!]) {
    for (const vendor of [kitchen, stationery]) {
      await prisma.schoolVendor.upsert({
        where: { schoolId_vendorId: { schoolId: school.id, vendorId: vendor.id } },
        update: { approved: true },
        create: { schoolId: school.id, vendorId: vendor.id, approved: true },
      });
    }
    for (const product of [lunch, breakfast, books, examPack]) {
      await prisma.schoolProduct.upsert({
        where: { schoolId_productId: { schoolId: school.id, productId: product.id } },
        update: { approved: true },
        create: { schoolId: school.id, productId: product.id, approved: true },
      });
    }
  }
  console.log(`✓ School catalog: Greenfield & Sunrise approved`);

  // Demo delivery partner (can log in at /login → /driver)
  const driverOwner = await prisma.user.upsert({
    where: { email: "driver@demo.ke" },
    update: demoUserRepair(passwordHash),
    create: {
      email: "driver@demo.ke",
      phoneE164: "+254712345030",
      passwordHash,
      firstName: "[DEMO] David",
      lastName: "Driver",
      status: UserStatus.ACTIVE,
      emailVerifiedAt: new Date(),
      phoneVerifiedAt: new Date(),
    },
  });
  const demoPartner = await prisma.deliveryPartner.upsert({
    where: { vehiclePlateNumber: "KCX 123A" },
    update: {
      ownerUserId: driverOwner.id,
      status: DeliveryPartnerStatus.APPROVED,
      primaryVehicleType: "VAN",
      logbookFileName: "demo-logbook.pdf",
      logbookMimeType: "application/pdf",
      logbookStoredName: "demo-logbook.pdf",
    },
    create: {
      ownerUserId: driverOwner.id,
      status: DeliveryPartnerStatus.APPROVED,
      county: "Nairobi",
      town: "Karen",
      serviceTowns: "Karen, Thika, Nyali",
      vehicleTypes: ["VAN", "PICKUP"],
      primaryVehicleType: "VAN",
      vehiclePlateNumber: "KCX 123A",
      logbookFileName: "demo-logbook.pdf",
      logbookMimeType: "application/pdf",
      logbookStoredName: "demo-logbook.pdf",
      termsAcceptedAt: new Date(),
    },
  });
  const driverRole = await prisma.userRole.findFirst({ where: { userId: driverOwner.id, role: Role.DRIVER } });
  if (driverRole) {
    await prisma.userRole.update({ where: { id: driverRole.id }, data: { scopeType: ScopeType.PLATFORM, scopeId: demoPartner.id } });
  } else {
    await prisma.userRole.create({
      data: { userId: driverOwner.id, role: Role.DRIVER, scopeType: ScopeType.PLATFORM, scopeId: demoPartner.id },
    });
  }
  for (const school of [greenfield!, sunrise!]) {
    await prisma.schoolDeliveryPartner.upsert({
      where: { schoolId_deliveryPartnerId: { schoolId: school.id, deliveryPartnerId: demoPartner.id } },
      update: { approved: true },
      create: { schoolId: school.id, deliveryPartnerId: demoPartner.id, approved: true },
    });
  }
  console.log(`✓ Delivery partner: driver@demo.ke (plate KCX 123A)`);

  // A couple of packed, unassigned orders so the school assignment flow is demoable.
  for (const [idx, student] of [students[0]!, students[2]!].entries()) {
    await prisma.order.upsert({
      where: { orderNumber: `DEMO-READY-${idx + 1}` },
      update: { status: OrderStatus.READY_FOR_DISPATCH, deliveryBatchId: null },
      create: {
        orderNumber: `DEMO-READY-${idx + 1}`,
        parentUserId: parents[idx]!.id,
        studentId: student.id,
        schoolId: greenfield!.id,
        vendorId: kitchen.id,
        status: OrderStatus.READY_FOR_DISPATCH,
        subtotalMinor: 35000,
        totalMinor: 35000,
        items: {
          create: { productId: lunch.id, productName: lunch.name, quantity: 1, unitPriceMinor: 35000, totalMinor: 35000 },
        },
      },
    });
  }
  console.log(`✓ Demo dispatch: 2 READY_FOR_DISPATCH orders awaiting school assignment`);

  // Demo support tickets for the support inbox
  const openTicket = await prisma.supportTicket.findFirst({
    where: { subject: "Wallet top-up not reflecting", userId: parents[0]!.id },
  });
  if (!openTicket) {
    await prisma.supportTicket.create({
      data: {
        userId: parents[0]!.id,
        category: "PAYMENTS",
        priority: TicketPriority.HIGH,
        status: TicketStatus.OPEN,
        subject: "Wallet top-up not reflecting",
        description: "I funded Brian's wallet but the balance is still the same after 10 minutes.",
        orderRef: null,
        messages: {
          create: {
            senderId: parents[0]!.id,
            body: "I funded Brian's wallet but the balance is still the same after 10 minutes.",
          },
        },
      },
    });
  }
  const inProgressTicket = await prisma.supportTicket.findFirst({
    where: { subject: "Wrong delivery school town", userId: parents[1]!.id },
  });
  if (!inProgressTicket) {
    await prisma.supportTicket.create({
      data: {
        userId: parents[1]!.id,
        category: "DELIVERY",
        priority: TicketPriority.MEDIUM,
        status: TicketStatus.IN_PROGRESS,
        subject: "Wrong delivery school town",
        description: "Order DEMO-READY-2 is going to the wrong campus pickup point.",
        orderRef: "DEMO-READY-2",
        assignedTo: supportStaff.id,
        messages: {
          create: [
            {
              senderId: parents[1]!.id,
              body: "Order DEMO-READY-2 is going to the wrong campus pickup point.",
            },
            {
              senderId: supportStaff.id,
              body: "Thanks — checking the school delivery batch assignment now.",
            },
          ],
        },
      },
    });
  }
  console.log(`✓ Support tickets: 2 demo cases for support@schoolmart.demo`);

  console.log(`\n✅ Seed complete!`);
  console.log(`\nDemo password for all accounts: ${DEMO_PASSWORD}`);
  console.log(`Demo student collection PIN: 1234`);
  console.log(`\nAccounts:`);
  console.log(`  Super Admin:  admin@schoolmart.demo`);
  console.log(`  Finance:      finance@schoolmart.demo`);
  console.log(`  Support:      support@schoolmart.demo`);
  console.log(`  School Admin: admin@greenfield.demo`);
  console.log(`  Parent:       parent1@demo.ke`);
  console.log(`  Student:      student.brian@demo.ke`);
  console.log(`  Vendor:       vendor.kitchen@demo.ke`);
  console.log(`  Vendor:       vendor.stationery@demo.ke`);
  console.log(`  Driver:       driver@demo.ke`);
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
