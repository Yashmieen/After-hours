import mongoose from "mongoose";
import { startOfDay } from "date-fns";
import {
  CustomerModel,
  InvoiceItemModel,
  InvoiceModel,
  ProductModel,
} from "@/models";
import {
  apiError,
  apiOk,
  ApiHttpError,
  requireAuthContext,
} from "@/lib/auth/context";
import { invoiceCreateSchema } from "@/lib/validations/schemas";

export async function GET(request: Request) {
  try {
    const { business } = await requireAuthContext();
    const { searchParams } = new URL(request.url);
    const statusFilter = searchParams.get("status")?.trim();

    const [invoices, customers, products] = await Promise.all([
      InvoiceModel.find({ businessId: business!._id })
        .sort({ issueDate: -1 })
        .lean(),
      CustomerModel.find({ businessId: business!._id }).lean(),
      ProductModel.find({ businessId: business!._id, isActive: true }).lean(),
    ]);

    const customerMap = new Map(customers.map((c) => [c._id.toString(), c]));
    const today = startOfDay(new Date());

    const mapped = invoices
      .map((inv) => {
        const outstandingMinor = Math.max(0, inv.totalMinor - inv.paidMinor);
        const computedStatus =
          outstandingMinor > 0 &&
          (inv.status === "sent" || inv.status === "partially_paid") &&
          new Date(inv.dueDate) < today
            ? "overdue"
            : inv.status;

        const cust = customerMap.get(inv.customerId.toString());
        return {
          id: inv._id.toString(),
          invoiceNumber: inv.invoiceNumber,
          customerId: inv.customerId.toString(),
          customerName: cust?.name || "Customer",
          customerEmail: cust?.email || "",
          issueDate: new Date(inv.issueDate).toISOString(),
          dueDate: new Date(inv.dueDate).toISOString(),
          status: computedStatus,
          currency: inv.currency,
          subtotalMinor: inv.subtotalMinor,
          discountTotalMinor: inv.discountTotalMinor,
          taxTotalMinor: inv.taxTotalMinor,
          totalMinor: inv.totalMinor,
          paidMinor: inv.paidMinor,
          outstandingMinor,
          notes: inv.notes || "",
          items: inv.items,
        };
      })
      .filter((i) => !statusFilter || statusFilter === "all" || i.status === statusFilter);

    return apiOk({
      currency: business!.currency,
      invoices: mapped,
      customers: customers
        .filter((c) => !c.archived)
        .map((c) => ({ id: c._id.toString(), name: c.name })),
      products: products.map((p) => ({
        id: p._id.toString(),
        name: p.name,
        sellingPriceMinor: p.sellingPriceMinor,
      })),
    });
  } catch (err) {
    return apiError(err);
  }
}

export async function POST(request: Request) {
  try {
    const { business } = await requireAuthContext();
    const body = await request.json();
    const parsed = invoiceCreateSchema.safeParse(body);
    if (!parsed.success) {
      throw new ApiHttpError(
        400,
        "VALIDATION_ERROR",
        parsed.error.issues[0]?.message || "Invalid invoice details",
        parsed.error.flatten()
      );
    }

    const d = parsed.data;
    if (!mongoose.Types.ObjectId.isValid(d.customerId)) {
      throw new ApiHttpError(400, "VALIDATION_ERROR", "Invalid customer ID");
    }

    const customer = await CustomerModel.findOne({
      _id: d.customerId,
      businessId: business!._id,
    });
    if (!customer) {
      throw new ApiHttpError(404, "NOT_FOUND", "Selected customer does not exist");
    }

    const productIds = d.items
      .map((i) => i.productId)
      .filter((pid): pid is string => Boolean(pid));

    if (productIds.length > 0) {
      const validIds = productIds.every((pid) =>
        mongoose.Types.ObjectId.isValid(pid)
      );
      if (!validIds) {
        throw new ApiHttpError(400, "VALIDATION_ERROR", "Invalid product ID in line items");
      }
      const ownedCount = await ProductModel.countDocuments({
        _id: { $in: productIds },
        businessId: business!._id,
      });
      if (ownedCount !== new Set(productIds).size) {
        throw new ApiHttpError(
          404,
          "NOT_FOUND",
          "Referenced product does not belong to this business"
        );
      }
    }

    let subtotalMinor = 0;
    let discountTotalMinor = 0;
    let taxTotalMinor = 0;

    const computedItems = d.items.map((item) => {
      const grossMinor = Math.round(item.quantity * item.unitPrice);
      const discountMinor = Math.min(grossMinor, Math.round(item.discount || 0));
      const lineSubtotalMinor = Math.max(0, grossMinor - discountMinor);
      const taxRateBps = Math.round(item.taxRatePct * 100);
      const lineTaxMinor = Math.round((lineSubtotalMinor * taxRateBps) / 10000);
      const lineTotalMinor = lineSubtotalMinor + lineTaxMinor;

      subtotalMinor += grossMinor;
      discountTotalMinor += discountMinor;
      taxTotalMinor += lineTaxMinor;

      return {
        productId:
          item.productId && mongoose.Types.ObjectId.isValid(item.productId)
            ? new mongoose.Types.ObjectId(item.productId)
            : undefined,
        description: item.description,
        quantity: item.quantity,
        unitPriceMinor: item.unitPrice,
        discountMinor,
        taxRateBps,
        lineSubtotalMinor,
        lineTaxMinor,
        lineTotalMinor,
      };
    });

    const totalMinor = subtotalMinor - discountTotalMinor + taxTotalMinor;
    const year = new Date().getFullYear();
    const existingInvoices = await InvoiceModel.find({
      businessId: business!._id,
      invoiceNumber: { $regex: `^INV-${year}-` },
    })
      .select("invoiceNumber")
      .lean();

    let maxSeq = 0;
    for (const inv of existingInvoices) {
      const numPart = Number(inv.invoiceNumber.split("-").pop() || 0);
      if (Number.isFinite(numPart) && numPart > maxSeq) {
        maxSeq = numPart;
      }
    }
    const invoiceNumber = `INV-${year}-${String(maxSeq + 1).padStart(3, "0")}`;

    const due = new Date(d.dueDate);
    const status =
      d.status === "sent" && due < startOfDay(new Date()) ? "overdue" : d.status;

    const invoice = await InvoiceModel.create({
      businessId: business!._id,
      customerId: customer._id,
      invoiceNumber,
      issueDate: new Date(d.issueDate),
      dueDate: due,
      status,
      currency: business!.currency,
      items: computedItems,
      subtotalMinor,
      discountTotalMinor,
      taxTotalMinor,
      totalMinor,
      paidMinor: 0,
      notes: d.notes,
    });

    await InvoiceItemModel.insertMany(
      computedItems.map((item) => ({
        ...item,
        businessId: business!._id,
        invoiceId: invoice._id,
      }))
    );

    return apiOk(
      {
        id: invoice._id.toString(),
        invoiceNumber: invoice.invoiceNumber,
        totalMinor: invoice.totalMinor,
        status: invoice.status,
      },
      201
    );
  } catch (err) {
    return apiError(err);
  }
}
