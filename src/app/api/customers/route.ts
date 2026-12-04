import { CustomerModel, InvoiceModel, PaymentModel } from "@/models";
import {
  apiError,
  apiOk,
  ApiHttpError,
  requireAuthContext,
} from "@/lib/auth/context";
import { customerCreateSchema } from "@/lib/validations/schemas";
import { startOfDay } from "date-fns";

export async function GET(request: Request) {
  try {
    const { business } = await requireAuthContext();
    const { searchParams } = new URL(request.url);
    const search = searchParams.get("search")?.trim();
    const includeArchived = searchParams.get("archived") === "true";

    const filter: Record<string, unknown> = {
      businessId: business!._id,
      archived: includeArchived ? { $in: [true, false] } : false,
    };
    if (search) {
      filter.$or = [
        { name: { $regex: search, $options: "i" } },
        { email: { $regex: search, $options: "i" } },
        { phone: { $regex: search, $options: "i" } },
      ];
    }

    const [customers, invoices, payments] = await Promise.all([
      CustomerModel.find(filter).sort({ name: 1 }).lean(),
      InvoiceModel.find({ businessId: business!._id }).lean(),
      PaymentModel.find({ businessId: business!._id }).lean(),
    ]);

    const today = startOfDay(new Date());

    // Compute customer balances strictly from invoices & payments (never an independent stored field)
    const invoiceStats = new Map<
      string,
      {
        outstandingMinor: number;
        overdueMinor: number;
        overdueCount: number;
        invoiceCount: number;
        totalBilledMinor: number;
      }
    >();

    for (const inv of invoices) {
      if (inv.status === "cancelled" || inv.status === "draft") continue;
      const cid = inv.customerId.toString();
      const cur = invoiceStats.get(cid) ?? {
        outstandingMinor: 0,
        overdueMinor: 0,
        overdueCount: 0,
        invoiceCount: 0,
        totalBilledMinor: 0,
      };
      const outstanding = Math.max(0, inv.totalMinor - inv.paidMinor);
      cur.invoiceCount += 1;
      cur.totalBilledMinor += inv.totalMinor;
      cur.outstandingMinor += outstanding;

      if (
        outstanding > 0 &&
        (inv.status === "overdue" || new Date(inv.dueDate) < today)
      ) {
        cur.overdueCount += 1;
        cur.overdueMinor += outstanding;
      }
      invoiceStats.set(cid, cur);
    }

    const paymentTotals = new Map<string, number>();
    for (const p of payments) {
      const cid = p.customerId.toString();
      paymentTotals.set(cid, (paymentTotals.get(cid) ?? 0) + p.amountMinor);
    }

    return apiOk({
      currency: business!.currency,
      customers: customers.map((c) => {
        const stats = invoiceStats.get(c._id.toString()) ?? {
          outstandingMinor: 0,
          overdueMinor: 0,
          overdueCount: 0,
          invoiceCount: 0,
          totalBilledMinor: 0,
        };
        return {
          id: c._id.toString(),
          name: c.name,
          email: c.email || "",
          phone: c.phone || "",
          address: c.address || "",
          notes: c.notes || "",
          archived: c.archived,
          outstandingBalanceMinor: stats.outstandingMinor,
          overdueBalanceMinor: stats.overdueMinor,
          overdueInvoicesCount: stats.overdueCount,
          invoiceCount: stats.invoiceCount,
          totalBilledMinor: stats.totalBilledMinor,
          totalPaidMinor: paymentTotals.get(c._id.toString()) ?? 0,
        };
      }),
    });
  } catch (err) {
    return apiError(err);
  }
}

export async function POST(request: Request) {
  try {
    const { business } = await requireAuthContext();
    const body = await request.json();
    const parsed = customerCreateSchema.safeParse(body);
    if (!parsed.success) {
      throw new ApiHttpError(
        400,
        "VALIDATION_ERROR",
        parsed.error.issues[0]?.message || "Invalid customer details"
      );
    }

    const customer = await CustomerModel.create({
      businessId: business!._id,
      name: parsed.data.name,
      email: parsed.data.email || undefined,
      phone: parsed.data.phone || undefined,
      address: parsed.data.address || undefined,
      notes: parsed.data.notes || undefined,
      archived: false,
    });

    return apiOk(
      {
        id: customer._id.toString(),
        name: customer.name,
        email: customer.email || "",
        phone: customer.phone || "",
        address: customer.address || "",
        notes: customer.notes || "",
        archived: customer.archived,
        outstandingBalanceMinor: 0,
        overdueBalanceMinor: 0,
        overdueInvoicesCount: 0,
        invoiceCount: 0,
        totalBilledMinor: 0,
        totalPaidMinor: 0,
      },
      201
    );
  } catch (err) {
    return apiError(err);
  }
}
