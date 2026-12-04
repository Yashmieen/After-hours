import mongoose from "mongoose";
import { startOfDay } from "date-fns";
import { InvoiceModel, PaymentModel, TransactionModel } from "@/models";
import {
  apiError,
  apiOk,
  ApiHttpError,
  requireAuthContext,
} from "@/lib/auth/context";
import { transactionUpdateSchema } from "@/lib/validations/schemas";

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { business } = await requireAuthContext();
    const { id } = await params;

    if (!mongoose.Types.ObjectId.isValid(id)) {
      throw new ApiHttpError(404, "NOT_FOUND", "Transaction not found");
    }

    const tx = await TransactionModel.findOne({
      _id: id,
      businessId: business!._id,
    }).lean();

    if (!tx) {
      throw new ApiHttpError(404, "NOT_FOUND", "Transaction not found");
    }

    return apiOk({
      id: tx._id.toString(),
      type: tx.type,
      amountMinor: tx.amountMinor,
      currency: tx.currency,
      category: tx.category,
      description: tx.description,
      date: new Date(tx.date).toISOString(),
      paymentMethod: tx.paymentMethod,
      referenceNumber: tx.referenceNumber || "",
      notes: tx.notes || "",
    });
  } catch (err) {
    return apiError(err);
  }
}

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { business } = await requireAuthContext();
    const { id } = await params;

    if (!mongoose.Types.ObjectId.isValid(id)) {
      throw new ApiHttpError(404, "NOT_FOUND", "Transaction not found");
    }

    const body = await request.json();
    const parsed = transactionUpdateSchema.safeParse(body);
    if (!parsed.success) {
      throw new ApiHttpError(
        400,
        "VALIDATION_ERROR",
        parsed.error.issues[0]?.message || "Invalid update payload",
        parsed.error.flatten()
      );
    }

    const existing = await TransactionModel.findOne({
      _id: id,
      businessId: business!._id,
    });
    if (!existing) {
      throw new ApiHttpError(404, "NOT_FOUND", "Transaction not found");
    }

    if (
      existing.invoiceId &&
      (parsed.data.amount !== undefined || parsed.data.type !== undefined)
    ) {
      throw new ApiHttpError(
        400,
        "INVOICE_LINKED_TRANSACTION",
        "Amount or type cannot be changed directly on an invoice-payment transaction; delete and re-record payment via Invoices instead"
      );
    }

    const updates: Record<string, unknown> = {};
    if (parsed.data.type !== undefined) updates.type = parsed.data.type;
    if (parsed.data.amount !== undefined) updates.amountMinor = parsed.data.amount;
    if (parsed.data.category !== undefined) updates.category = parsed.data.category;
    if (parsed.data.description !== undefined) updates.description = parsed.data.description;
    if (parsed.data.date !== undefined) updates.date = new Date(parsed.data.date);
    if (parsed.data.paymentMethod !== undefined) updates.paymentMethod = parsed.data.paymentMethod;
    if (parsed.data.referenceNumber !== undefined) updates.referenceNumber = parsed.data.referenceNumber;
    if (parsed.data.notes !== undefined) updates.notes = parsed.data.notes;

    const tx = await TransactionModel.findOneAndUpdate(
      { _id: id, businessId: business!._id },
      { $set: updates },
      { new: true }
    );

    if (!tx) {
      throw new ApiHttpError(404, "NOT_FOUND", "Transaction not found");
    }

    return apiOk({
      id: tx._id.toString(),
      type: tx.type,
      amountMinor: tx.amountMinor,
      currency: tx.currency,
      category: tx.category,
      description: tx.description,
      date: tx.date.toISOString(),
      paymentMethod: tx.paymentMethod,
      referenceNumber: tx.referenceNumber || "",
      notes: tx.notes || "",
    });
  } catch (err) {
    return apiError(err);
  }
}

export async function DELETE(
  _request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { business } = await requireAuthContext();
    const { id } = await params;

    if (!mongoose.Types.ObjectId.isValid(id)) {
      throw new ApiHttpError(404, "NOT_FOUND", "Transaction not found");
    }

    const deleted = await TransactionModel.findOneAndDelete({
      _id: id,
      businessId: business!._id,
    });

    if (!deleted) {
      throw new ApiHttpError(404, "NOT_FOUND", "Transaction not found");
    }

    // Keep linked invoice payment & receivables consistent if deleting a payment tx
    if (deleted.invoiceId) {
      await PaymentModel.deleteMany({
        businessId: business!._id,
        transactionId: deleted._id,
      });
      const invoice = await InvoiceModel.findOne({
        _id: deleted.invoiceId,
        businessId: business!._id,
      });
      if (invoice) {
        const remainingPayments = await PaymentModel.find({
          businessId: business!._id,
          invoiceId: invoice._id,
        }).lean();
        const paidMinor = remainingPayments.reduce(
          (sum, p) => sum + p.amountMinor,
          0
        );
        invoice.paidMinor = paidMinor;
        if (paidMinor >= invoice.totalMinor) {
          invoice.status = "paid";
        } else if (paidMinor > 0) {
          invoice.status = "partially_paid";
        } else {
          invoice.status =
            new Date(invoice.dueDate) < startOfDay(new Date())
              ? "overdue"
              : "sent";
        }
        await invoice.save();
      }
    }

    return apiOk({ deleted: true, id });
  } catch (err) {
    return apiError(err);
  }
}
