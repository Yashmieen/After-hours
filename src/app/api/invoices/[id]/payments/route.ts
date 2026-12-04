import mongoose from "mongoose";
import { InvoiceModel, PaymentModel, TransactionModel } from "@/models";
import {
  apiError,
  apiOk,
  ApiHttpError,
  requireAuthContext,
} from "@/lib/auth/context";
import { invoicePaymentSchema } from "@/lib/validations/schemas";

export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { user, business } = await requireAuthContext();
    const { id } = await params;

    if (!mongoose.Types.ObjectId.isValid(id)) {
      throw new ApiHttpError(404, "NOT_FOUND", "Invoice not found");
    }

    const body = await request.json();
    const parsed = invoicePaymentSchema.safeParse(body);
    if (!parsed.success) {
      throw new ApiHttpError(
        400,
        "VALIDATION_ERROR",
        parsed.error.issues[0]?.message || "Invalid payment details",
        parsed.error.flatten()
      );
    }

    const invoice = await InvoiceModel.findOne({
      _id: id,
      businessId: business!._id,
    });
    if (!invoice) {
      throw new ApiHttpError(404, "NOT_FOUND", "Invoice not found");
    }
    if (invoice.status === "cancelled") {
      throw new ApiHttpError(
        400,
        "INVOICE_CANCELLED",
        "Cannot record payment against a cancelled invoice"
      );
    }

    const remainingMinor = Math.max(0, invoice.totalMinor - invoice.paidMinor);
    if (remainingMinor <= 0) {
      throw new ApiHttpError(
        400,
        "ALREADY_PAID",
        "Invoice is already fully paid"
      );
    }
    if (parsed.data.amount > remainingMinor) {
      throw new ApiHttpError(
        400,
        "OVERPAYMENT",
        "Payment amount cannot exceed remaining invoice balance"
      );
    }

    // Record cash-inflow income transaction + payment + updated invoice status consistently
    const tx = await TransactionModel.create({
      businessId: business!._id,
      createdBy: user._id,
      type: "income",
      amountMinor: parsed.data.amount,
      currency: business!.currency,
      category: "Product Sales",
      description: `Invoice ${invoice.invoiceNumber} payment`,
      date: new Date(parsed.data.paymentDate),
      paymentMethod: parsed.data.paymentMethod,
      referenceNumber: parsed.data.referenceNumber || invoice.invoiceNumber,
      notes: parsed.data.notes,
      invoiceId: invoice._id,
      customerId: invoice.customerId,
    });

    const payment = await PaymentModel.create({
      businessId: business!._id,
      invoiceId: invoice._id,
      customerId: invoice.customerId,
      transactionId: tx._id,
      amountMinor: parsed.data.amount,
      paymentDate: new Date(parsed.data.paymentDate),
      paymentMethod: parsed.data.paymentMethod,
      referenceNumber: parsed.data.referenceNumber,
      notes: parsed.data.notes,
    });

    invoice.paidMinor += parsed.data.amount;
    invoice.status =
      invoice.paidMinor >= invoice.totalMinor ? "paid" : "partially_paid";
    await invoice.save();

    return apiOk(
      {
        paymentId: payment._id.toString(),
        transactionId: tx._id.toString(),
        invoiceStatus: invoice.status,
        paidMinor: invoice.paidMinor,
        outstandingMinor: Math.max(0, invoice.totalMinor - invoice.paidMinor),
      },
      201
    );
  } catch (err) {
    return apiError(err);
  }
}
