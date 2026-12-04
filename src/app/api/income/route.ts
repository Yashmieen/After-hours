import { TransactionModel, CustomerModel, ProductModel } from "@/models";
import { apiError, apiOk, requireAuthContext } from "@/lib/auth/context";
import {
  createBusinessTransaction,
  queryBusinessTransactions,
} from "@/lib/transactions/tx-helpers";
import {
  buildCategoryBreakdown,
  buildTrendSeries,
  calculatePeriodTotals,
  resolveDateWindow,
  type DateRangePreset,
} from "@/services/financial-calculation.service";

export async function GET(request: Request) {
  try {
    const { business } = await requireAuthContext();
    const { searchParams } = new URL(request.url);
    const preset = (searchParams.get("range") || "this_month") as DateRangePreset;
    const customStart = searchParams.get("startDate");
    const customEnd = searchParams.get("endDate");
    const window = resolveDateWindow(preset, customStart, customEnd);

    const [listResult, allIncomeTx, customers, products] = await Promise.all([
      queryBusinessTransactions(business!._id, searchParams, "income"),
      TransactionModel.find({
        businessId: business!._id,
        type: { $in: ["income", "refund"] },
      })
        .sort({ date: -1 })
        .lean(),
      CustomerModel.find({ businessId: business!._id, archived: false })
        .select("name")
        .lean(),
      ProductModel.find({ businessId: business!._id, isActive: true })
        .select("name sellingPriceMinor category")
        .lean(),
    ]);

    const currentTx = allIncomeTx.filter(
      (t) => new Date(t.date) >= window.start && new Date(t.date) <= window.end
    );
    const prevTx = allIncomeTx.filter(
      (t) =>
        new Date(t.date) >= window.prevStart && new Date(t.date) <= window.prevEnd
    );

    const currentTotals = calculatePeriodTotals(currentTx);
    const prevTotals = calculatePeriodTotals(prevTx);

    const customerMap = new Map(customers.map((c) => [c._id.toString(), c.name]));
    const productMap = new Map(products.map((p) => [p._id.toString(), p.name]));

    const byCustomerMap = new Map<string, number>();
    const byProductMap = new Map<string, number>();

    for (const tx of currentTx) {
      if (tx.type !== "income") continue;
      if (tx.customerId) {
        const name = customerMap.get(tx.customerId.toString()) || "Direct Customer";
        byCustomerMap.set(name, (byCustomerMap.get(name) ?? 0) + tx.amountMinor);
      }
      if (tx.productId) {
        const name = productMap.get(tx.productId.toString()) || "Other Product";
        byProductMap.set(name, (byProductMap.get(name) ?? 0) + tx.amountMinor);
      }
    }

    return apiOk({
      ...listResult,
      currency: business!.currency,
      summary: {
        currentRevenueMinor: currentTotals.totalRevenueMinor,
        previousRevenueMinor: prevTotals.totalRevenueMinor,
        byCategory: buildCategoryBreakdown(currentTx, "income"),
        byCustomer: Array.from(byCustomerMap.entries())
          .map(([name, amountMinor]) => ({ name, amountMinor }))
          .sort((a, b) => b.amountMinor - a.amountMinor),
        byProduct: Array.from(byProductMap.entries())
          .map(([name, amountMinor]) => ({ name, amountMinor }))
          .sort((a, b) => b.amountMinor - a.amountMinor),
        monthlyTrend: buildTrendSeries(allIncomeTx, "monthly"),
      },
      customers: customers.map((c) => ({ id: c._id.toString(), name: c.name })),
      products: products.map((p) => ({
        id: p._id.toString(),
        name: p.name,
        sellingPriceMinor: p.sellingPriceMinor,
        category: p.category,
      })),
    });
  } catch (err) {
    return apiError(err);
  }
}

export async function POST(request: Request) {
  try {
    const { user, business } = await requireAuthContext();
    const body = await request.json();
    const created = await createBusinessTransaction({
      business: business!,
      user,
      rawBody: body,
      forcedType: "income",
    });
    return apiOk(created, 201);
  } catch (err) {
    return apiError(err);
  }
}
