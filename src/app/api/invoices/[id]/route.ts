import mongoose from "mongoose";
import { CustomerModel, InvoiceItemModel, InvoiceModel, PaymentModel } from "@/models";
import {
  apiError,
  apiOk,
  ApiHttpError,
  requireAuthContext,
} from "@/lib/auth/context";

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { business } = await requireAuthContext();
    const { id } = await params;

    if (!mongoose.Types.ObjectId.isValid(id)) {
      throw new ApiHttpError(404, "NOT_FOUND", "Invoice not found");
    }

    const invoice = await InvoiceModel.findOne({
      _id: id,
      businessId: business!._id,
    }).lean();

    if (!invoice) {
      throw new ApiHttpError(404, "NOT_FOUND", "Invoice not found");
    }

    const [customer, payments] = await Promise.all([
      CustomerModel.findOne({
        _id: invoice.customerId,
        businessId: business!._id,
      }).lean(),
      PaymentModel.find({
        invoiceId: invoice._id,
        businessId: business!._id,
      })
        .sort({ paymentDate: -1 })
        .lean(),
    ]);

    return apiOk({
      currency: business!.currency,
      invoice: {
        id: invoice._id.toString(),
        invoiceNumber: invoice.invoiceNumber,
        issueDate: new Date(invoice.issueDate).toISOString(),
        dueDate: new Date(invoice.dueDate).toISOString(),
        status: invoice.status,
        subtotalMinor: invoice.subtotalMinor,
        discountTotalMinor: invoice.discountTotalMinor,
        taxTotalMinor: invoice.taxTotalMinor,
        totalMinor: invoice.totalMinor,
        paidMinor: invoice.paidMinor,
        outstandingMinor: Math.max(0, invoice.totalMinor - invoice.paidMinor),
        notes: invoice.notes || "",
        items: invoice.items,
        customer: customer
          ? {
              id: customer._id.toString(),
              name: customer.name,
              email: customer.email || "",
              phone: customer.phone || "",
              address: customer.address || "",
            }
          : null,
      },
      payments: payments.map((p) => ({
        id: p._id.toString(),
        amountMinor: p.amountMinor,
        paymentDate: new Date(p.paymentDate).toISOString(),
        paymentMethod: p.paymentMethod,
        referenceNumber: p.referenceNumber || "",
        notes: p.notes || "",
      })),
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
      throw new ApiHttpError(404, "NOT_FOUND", "Invoice not found");
    }

    const body = await request.json();
    const allowedStatus = ["draft", "sent", "cancelled"];
    if (!body?.status || !allowedStatus.includes(body.status)) {
      throw new ApiHttpError(
        400,
        "VALIDATION_ERROR",
        "Status can only be updated to draft, sent, or cancelled"
      );
    }

    const invoice = await InvoiceModel.findOne({
      _id: id,
      businessId: business!._id,
    });
    if (!invoice) {
      throw new ApiHttpError(404, "NOT_FOUND", "Invoice not found");
    }
    if (invoice.paidMinor > 0 && body.status === "cancelled") {
      throw new ApiHttpError(
        400,
        "CANNOT_CANCEL_PAID",
        "Cannot cancel an invoice that already has recorded payments"
      );
    }

    invoice.status = body.status;
    await invoice.save();

    return apiOk({ id: invoice._id.toString(), status: invoice.status });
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
      throw new ApiHttpError(404, "NOT_FOUND", "Invoice not found");
    }

    const invoice = await InvoiceModel.findOne({
      _id: id,
      businessId: business!._id,
    });
    if (!invoice) {
      throw new ApiHttpError(404, "NOT_FOUND", "Invoice not found");
    }
    if (invoice.paidMinor > 0) {
      throw new ApiHttpError(
        400,
        "CANNOT_DELETE_PAID",
        "Cannot delete an invoice with recorded payments; cancel or adjust instead"
      );
    }

    await Promise.all([
      InvoiceModel.deleteOne({ _id: invoice._id, businessId: business!._id }),
      InvoiceItemModel.deleteMany({
        invoiceId: invoice._id,
        businessId: business!._id,
      }),
    ]);

    return apiOk({ deleted: true, id });
  } catch (err) {
    return apiError(err);
  }
}
