// @vitest-environment node
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import mongoose from "mongoose";
import {
  UserModel,
  BusinessModel,
  TransactionModel,
  CustomerModel,
  InvoiceModel,
  PaymentModel,
} from "@/models";
import {
  hashPassword,
  verifyPassword,
  signSessionToken,
  verifySessionToken,
} from "@/lib/auth/session";
import { seedDefaultCategories } from "@/lib/categories/default-categories";
import {
  calculateClosingCash,
  calculateOutstandingReceivables,
} from "@/services/financial-calculation.service";

const TEST_DB_URI =
  process.env.TEST_MONGODB_URI || "mongodb://127.0.0.1:27017/personal_ai_cfo_test";

describe("MongoDB persistence, auth, and business isolation", () => {
  let connected = false;

  beforeAll(async () => {
    try {
      await mongoose.connect(TEST_DB_URI, { serverSelectionTimeoutMS: 3000 });
      connected = mongoose.connection.readyState === 1;
      if (connected) {
        await mongoose.connection.dropDatabase();
        await TransactionModel.createIndexes();
      }
    } catch {
      connected = false;
    }
  });

  afterAll(async () => {
    if (connected) {
      await mongoose.connection.dropDatabase();
      await mongoose.disconnect();
    }
  });

  it("hashes passwords and verifies signed JWT session tokens", async () => {
    const hash = await hashPassword("StrongPass@2026");
    expect(await verifyPassword("StrongPass@2026", hash)).toBe(true);
    expect(await verifyPassword("WrongPass", hash)).toBe(false);

    const token = await signSessionToken({
      userId: "507f1f77bcf86cd799439011",
      email: "test@example.com",
      name: "Test User",
    });
    const decoded = await verifySessionToken(token);
    expect(decoded?.email).toBe("test@example.com");
  });

  it("persists businesses, enforces isolation, and maintains ledger/receivables integrity", async () => {
    if (!connected) return;

    const u1 = await UserModel.create({
      name: "Founder One",
      email: "founder1@example.com",
      passwordHash: await hashPassword("PassOne@2026!"),
    });
    const u2 = await UserModel.create({
      name: "Founder Two",
      email: "founder2@example.com",
      passwordHash: await hashPassword("PassTwo@2026!"),
    });

    const biz1 = await BusinessModel.create({
      userId: u1._id,
      name: "Alpha Studio",
      businessType: "Services",
      industry: "Software",
      country: "India",
      currency: "INR",
      initialCashMinor: 500000,
      monthlyRevenueEstimateMinor: 300000,
      employeeCount: 4,
      onboardingCompleted: true,
    });
    await seedDefaultCategories(biz1._id);

    const biz2 = await BusinessModel.create({
      userId: u2._id,
      name: "Beta Retail",
      businessType: "Retail",
      industry: "Retail",
      country: "India",
      currency: "INR",
      initialCashMinor: 100000,
      monthlyRevenueEstimateMinor: 50000,
      employeeCount: 2,
      onboardingCompleted: true,
    });

    await TransactionModel.create({
      businessId: biz1._id,
      createdBy: u1._id,
      type: "income",
      amountMinor: 250000,
      currency: "INR",
      category: "Consulting Services",
      description: "Client Milestone",
      date: new Date(),
      paymentMethod: "bank_transfer",
    });

    const biz1Txs = await TransactionModel.find({ businessId: biz1._id }).lean();
    const biz2Txs = await TransactionModel.find({ businessId: biz2._id }).lean();
    expect(biz1Txs.length).toBe(1);
    expect(biz2Txs.length).toBe(0);

    const cash1 = calculateClosingCash(biz1.initialCashMinor, biz1Txs);
    expect(cash1.closingCashMinor).toBe(750000);

    // Invoice partial payment & receivables consistency
    const cust = await CustomerModel.create({
      businessId: biz2._id,
      name: "Beta Buyer",
    });
    const inv = await InvoiceModel.create({
      businessId: biz2._id,
      customerId: cust._id,
      invoiceNumber: "INV-TEST-001",
      issueDate: new Date(),
      dueDate: new Date(Date.now() + 86400000 * 10),
      status: "sent",
      currency: "INR",
      items: [
        {
          description: "Consulting",
          quantity: 1,
          unitPriceMinor: 100000,
          discountMinor: 0,
          taxRateBps: 0,
          lineSubtotalMinor: 100000,
          lineTaxMinor: 0,
          lineTotalMinor: 100000,
        },
      ],
      subtotalMinor: 100000,
      discountTotalMinor: 0,
      taxTotalMinor: 0,
      totalMinor: 100000,
      paidMinor: 0,
    });

    await PaymentModel.create({
      businessId: biz2._id,
      invoiceId: inv._id,
      customerId: cust._id,
      amountMinor: 40000,
      paymentDate: new Date(),
      paymentMethod: "upi",
    });
    inv.paidMinor = 40000;
    inv.status = "partially_paid";
    await inv.save();

    const biz2Invs = await InvoiceModel.find({ businessId: biz2._id }).lean();
    const rec = calculateOutstandingReceivables(biz2Invs);
    expect(rec.totalReceivablesMinor).toBe(60000);

    // Unique recurring occurrence key prevents duplicate recurring transactions
    const occKey = "rec123:2026-12-01";
    await TransactionModel.create({
      businessId: biz2._id,
      createdBy: u2._id,
      type: "expense",
      amountMinor: 10000,
      currency: "INR",
      category: "Rent",
      description: "Monthly Rent",
      date: new Date("2026-12-01"),
      paymentMethod: "bank_transfer",
      recurringOccurrenceKey: occKey,
    });

    await expect(
      TransactionModel.create({
        businessId: biz2._id,
        createdBy: u2._id,
        type: "expense",
        amountMinor: 10000,
        currency: "INR",
        category: "Rent",
        description: "Monthly Rent",
        date: new Date("2026-12-01"),
        paymentMethod: "bank_transfer",
        recurringOccurrenceKey: occKey,
      })
    ).rejects.toThrow();

    // Persistence across disconnect & reconnect
    await mongoose.disconnect();
    await mongoose.connect(TEST_DB_URI, { serverSelectionTimeoutMS: 3000 });
    const persisted = await BusinessModel.findById(biz1._id).lean();
    expect(persisted?.name).toBe("Alpha Studio");
  });
});
