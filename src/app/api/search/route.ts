import {
  CustomerModel,
  InvoiceModel,
  ProductModel,
  TransactionModel,
} from "@/models";
import { apiError, apiOk, requireAuthContext } from "@/lib/auth/context";

export async function GET(request: Request) {
  try {
    const { business } = await requireAuthContext();
    const { searchParams } = new URL(request.url);
    const q = searchParams.get("q")?.trim();

    if (!q || q.length < 2) {
      return apiOk({ results: [] });
    }

    const regex = { $regex: q, $options: "i" };
    const [transactions, invoices, customers, products] = await Promise.all([
      TransactionModel.find({
        businessId: business!._id,
        $or: [{ description: regex }, { category: regex }, { referenceNumber: regex }],
      })
        .sort({ date: -1 })
        .limit(5)
        .lean(),
      InvoiceModel.find({
        businessId: business!._id,
        $or: [{ invoiceNumber: regex }, { notes: regex }],
      })
        .limit(4)
        .lean(),
      CustomerModel.find({
        businessId: business!._id,
        $or: [{ name: regex }, { email: regex }],
      })
        .limit(4)
        .lean(),
      ProductModel.find({
        businessId: business!._id,
        $or: [{ name: regex }, { sku: regex }],
      })
        .limit(4)
        .lean(),
    ]);

    const results = [
      ...transactions.map((t) => ({
        kind: "Transaction",
        id: t._id.toString(),
        title: t.description,
        subtitle: `${t.category} • ${t.type}`,
        href: "/transactions",
      })),
      ...invoices.map((i) => ({
        kind: "Invoice",
        id: i._id.toString(),
        title: i.invoiceNumber,
        subtitle: `Status: ${i.status}`,
        href: "/invoices",
      })),
      ...customers.map((c) => ({
        kind: "Customer",
        id: c._id.toString(),
        title: c.name,
        subtitle: c.email || "Customer profile",
        href: "/customers",
      })),
      ...products.map((p) => ({
        kind: "Product",
        id: p._id.toString(),
        title: p.name,
        subtitle: `SKU: ${p.sku}`,
        href: "/products",
      })),
    ];

    return apiOk({ results });
  } catch (err) {
    return apiError(err);
  }
}
