import { z } from "zod";
import { parseDecimalToMinor } from "@/lib/utils/money";

export const registerSchema = z
  .object({
    name: z.string().trim().min(2, "Full name is required").max(120),
    email: z.string().trim().email("Valid email address is required").toLowerCase(),
    password: z
      .string()
      .min(8, "Password must be at least 8 characters")
      .max(128),
    confirmPassword: z.string(),
  })
  .refine((v) => v.password === v.confirmPassword, {
    path: ["confirmPassword"],
    message: "Passwords do not match",
  });

export const loginSchema = z.object({
  email: z.string().trim().email("Valid email address is required").toLowerCase(),
  password: z.string().min(1, "Password is required"),
});

export const forgotPasswordSchema = z.object({
  email: z.string().trim().email("Valid email is required").toLowerCase(),
});

export const resetPasswordSchema = z
  .object({
    token: z.string().min(10, "Invalid reset token"),
    password: z.string().min(8, "Password must be at least 8 characters"),
    confirmPassword: z.string(),
  })
  .refine((v) => v.password === v.confirmPassword, {
    path: ["confirmPassword"],
    message: "Passwords do not match",
  });

export const onboardingSchema = z.object({
  name: z.string().trim().min(2, "Business name is required").max(160),
  businessType: z.string().trim().min(2, "Business type is required").max(80),
  industry: z.string().trim().min(2, "Industry is required").max(80),
  country: z.string().trim().min(2, "Country is required").max(80),
  currency: z.enum(["INR", "USD", "EUR", "GBP", "AUD", "CAD", "SGD"]),
  financialYearStartMonth: z.coerce.number().int().min(1).max(12),
  initialCash: z.union([z.number(), z.string()]).transform((val, ctx) => {
    try {
      const minor = parseDecimalToMinor(val);
      if (minor < 0) {
        ctx.addIssue({
          code: "custom",
          message: "Initial cash cannot be negative",
        });
        return z.NEVER;
      }
      return minor;
    } catch {
      ctx.addIssue({ code: "custom", message: "Invalid initial cash amount" });
      return z.NEVER;
    }
  }),
  monthlyRevenueEstimate: z
    .union([z.number(), z.string()])
    .transform((val, ctx) => {
      try {
        const minor = parseDecimalToMinor(val);
        if (minor < 0) {
          ctx.addIssue({
            code: "custom",
            message: "Monthly revenue estimate cannot be negative",
          });
          return z.NEVER;
        }
        return minor;
      } catch {
        ctx.addIssue({
          code: "custom",
          message: "Invalid monthly revenue estimate",
        });
        return z.NEVER;
      }
    }),
  employeeCount: z.coerce.number().int().min(0).max(100000),
});

export const moneyPositiveSchema = z
  .union([z.number(), z.string()])
  .transform((val, ctx) => {
    try {
      const minor = parseDecimalToMinor(val);
      if (minor <= 0) {
        ctx.addIssue({
          code: "custom",
          message: "Amount must be greater than zero",
        });
        return z.NEVER;
      }
      return minor;
    } catch {
      ctx.addIssue({ code: "custom", message: "Invalid monetary amount" });
      return z.NEVER;
    }
  });

export const moneyNonNegativeSchema = z
  .union([z.number(), z.string()])
  .transform((val, ctx) => {
    try {
      const minor = parseDecimalToMinor(val);
      if (minor < 0) {
        ctx.addIssue({
          code: "custom",
          message: "Amount cannot be negative",
        });
        return z.NEVER;
      }
      return minor;
    } catch {
      ctx.addIssue({ code: "custom", message: "Invalid monetary amount" });
      return z.NEVER;
    }
  });

export const transactionCreateSchema = z.object({
  type: z.enum(["income", "expense", "transfer", "refund", "adjustment"]),
  amount: moneyPositiveSchema,
  category: z.string().trim().min(1, "Category is required").max(80),
  description: z.string().trim().min(2, "Description is required").max(240),
  date: z.string().refine((s) => !Number.isNaN(Date.parse(s)), "Valid date is required"),
  paymentMethod: z.enum([
    "bank_transfer",
    "upi",
    "card",
    "cash",
    "cheque",
    "other",
  ]),
  referenceNumber: z.string().trim().max(80).optional(),
  notes: z.string().trim().max(1000).optional(),
  attachmentUrl: z
    .string()
    .trim()
    .max(500)
    .refine(
      (val) =>
        !val ||
        val.startsWith("https://") ||
        val.startsWith("http://") ||
        val.startsWith("/"),
      "Attachment URL must use http(s) or a relative path"
    )
    .optional(),
  customerId: z.string().optional(),
  productId: z.string().optional(),
  recurring: z
    .object({
      enabled: z.boolean(),
      frequency: z.enum(["weekly", "monthly", "quarterly", "yearly"]),
    })
    .optional(),
});

export const transactionUpdateSchema = z.object({
  type: z.enum(["income", "expense", "transfer", "refund", "adjustment"]).optional(),
  amount: moneyPositiveSchema.optional(),
  category: z.string().trim().min(1).max(80).optional(),
  description: z.string().trim().min(2).max(240).optional(),
  date: z
    .string()
    .refine((s) => !Number.isNaN(Date.parse(s)), "Valid date is required")
    .optional(),
  paymentMethod: z
    .enum(["bank_transfer", "upi", "card", "cash", "cheque", "other"])
    .optional(),
  referenceNumber: z.string().trim().max(80).optional(),
  notes: z.string().trim().max(1000).optional(),
});

export const productCreateSchema = z.object({
  name: z.string().trim().min(2, "Product name is required").max(140),
  sku: z.string().trim().min(1, "SKU is required").max(60),
  category: z.string().trim().min(1, "Category is required").max(80),
  sellingPrice: moneyPositiveSchema,
  unitCost: moneyNonNegativeSchema,
  variableCost: moneyNonNegativeSchema.optional().default(0),
  fixedCostAllocation: moneyNonNegativeSchema.optional().default(0),
  estimatedMonthlyUnits: z.coerce.number().int().min(0).max(1000000).default(10),
});

export const customerCreateSchema = z.object({
  name: z.string().trim().min(2, "Customer name is required").max(140),
  email: z.string().trim().email("Valid email").optional().or(z.literal("")),
  phone: z.string().trim().max(40).optional(),
  address: z.string().trim().max(300).optional(),
  notes: z.string().trim().max(1000).optional(),
});

export const invoiceCreateSchema = z.object({
  customerId: z.string().min(1, "Customer is required"),
  issueDate: z.string().refine((s) => !Number.isNaN(Date.parse(s)), "Valid issue date"),
  dueDate: z.string().refine((s) => !Number.isNaN(Date.parse(s)), "Valid due date"),
  status: z.enum(["draft", "sent"]).default("sent"),
  notes: z.string().trim().max(1000).optional(),
  items: z
    .array(
      z.object({
        productId: z.string().optional(),
        description: z.string().trim().min(1, "Item description required").max(240),
        quantity: z.coerce.number().positive("Quantity must be positive"),
        unitPrice: moneyNonNegativeSchema,
        discount: moneyNonNegativeSchema.optional().default(0),
        taxRatePct: z.coerce.number().min(0).max(100).default(0),
      })
    )
    .min(1, "At least one line item is required"),
});

export const invoicePaymentSchema = z.object({
  amount: moneyPositiveSchema,
  paymentDate: z
    .string()
    .refine((s) => !Number.isNaN(Date.parse(s)), "Valid payment date"),
  paymentMethod: z.enum([
    "bank_transfer",
    "upi",
    "card",
    "cash",
    "cheque",
    "other",
  ]),
  referenceNumber: z.string().trim().max(80).optional(),
  notes: z.string().trim().max(500).optional(),
});

export const simulatorInputSchema = z.object({
  salesChangePct: z.number().min(-90).max(300).default(0),
  expensesChangePct: z.number().min(-90).max(300).default(0),
  priceChangePct: z.number().min(-50).max(200).default(0),
  newHiresCount: z.number().int().min(0).max(100).default(0),
  avgMonthlySalaryMinor: z.number().int().min(0).default(4500000),
  rentChangePct: z.number().min(-50).max(200).default(0),
  marketingChangePct: z.number().min(-90).max(500).default(0),
  horizonMonths: z.number().int().min(1).max(12).default(3),
});

export const settingsUpdateSchema = z.object({
  business: z
    .object({
      name: z.string().trim().min(2).max(160).optional(),
      businessType: z.string().trim().min(2).max(80).optional(),
      industry: z.string().trim().min(2).max(80).optional(),
      country: z.string().trim().min(2).max(80).optional(),
      currency: z.enum(["INR", "USD", "EUR", "GBP", "AUD", "CAD", "SGD"]).optional(),
      financialYearStartMonth: z.number().int().min(1).max(12).optional(),
      initialCashMinor: z.number().int().min(0).optional(),
      monthlyRevenueEstimateMinor: z.number().int().min(0).optional(),
      employeeCount: z.number().int().min(0).optional(),
    })
    .optional(),
  settings: z
    .object({
      taxRateDefaultBps: z.number().int().min(0).max(5000).optional(),
      lowCashThresholdMinor: z.number().int().min(0).optional(),
      expenseSpikeThresholdPct: z.number().int().min(1).max(200).optional(),
      revenueDropThresholdPct: z.number().int().min(1).max(99).optional(),
      overdueReminderDays: z.number().int().min(0).max(90).optional(),
      notificationsEnabled: z.boolean().optional(),
      emailAlertsEnabled: z.boolean().optional(),
      aiProvider: z.enum(["auto", "gemini", "deterministic"]).optional(),
      aiModel: z.string().trim().min(1).max(80).optional(),
    })
    .optional(),
  profile: z
    .object({
      name: z.string().trim().min(2).max(120).optional(),
    })
    .optional(),
});
