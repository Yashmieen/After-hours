import mongoose from "mongoose";
import { CustomerModel, InvoiceModel, PaymentModel } from "@/models";
import {
  apiError,
  apiOk,
  ApiHttpError,
  requireAuthContext,
} from "@/lib/auth/context";
import { customerCreateSchema } from "@/lib/validations/schemas";

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { business } = await requireAuthContext();
    const { id } = await params;

    if (!mongoose.Types.ObjectId.isValid(id)) {
      throw new ApiHttpError(404, "NOT_FOUND", "Customer not found");
    }

    const customer = await CustomerModel.findOne({
      _id: id,
      businessId: business!._id,
    }).lean();

    if (!customer) {
      throw new ApiHttpError(404, "NOT_FOUND", "Customer not found");
    }

    const [invoices, payments] = await Promise.all([
      InvoiceModel.find({
        businessId: business!._id,
        customerId: customer._id,
      })
        .sort({ issueDate: -1 })
        .lean(),
      PaymentModel.find({
        businessId: business!._id,
        customerId: customer._id,
      })
        .sort({ paymentDate: -1 })
        .lean(),
    ]);

    const outstandingBalanceMinor = invoices
      .filter((i) => i.status !== "cancelled" && i.status !== "draft")
      .reduce((s, i) => s + Math.max(0, i.totalMinor - i.paidMinor), 0);

    return apiOk({
      currency: business!.currency,
      customer: {
        id: customer._id.toString(),
        name: customer.name,
        email: customer.email || "",
        phone: customer.phone || "",
        address: customer.address || "",
        notes: customer.notes || "",
        archived: customer.archived,
        outstandingBalanceMinor,
      },
      invoices: invoices.map((i) => ({
        id: i._id.toString(),
        invoiceNumber: i.invoiceNumber,
        issueDate: new Date(i.issueDate).toISOString(),
        dueDate: new Date(i.dueDate).toISOString(),
        status: i.status,
        totalMinor: i.totalMinor,
        paidMinor: i.paidMinor,
        outstandingMinor: Math.max(0, i.totalMinor - i.paidMinor),
      })),
      payments: payments.map((p) => ({
        id: p._id.toString(),
        invoiceId: p.invoiceId.toString(),
        amountMinor: p.amountMinor,
        paymentDate: new Date(p.paymentDate).toISOString(),
        paymentMethod: p.paymentMethod,
        referenceNumber: p.referenceNumber || "",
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
      throw new ApiHttpError(404, "NOT_FOUND", "Customer not found");
    }

    const body = await request.json();
    const parsed = customerCreateSchema.partial().safeParse(body);
    if (!parsed.success) {
      throw new ApiHttpError(
        400,
        "VALIDATION_ERROR",
        parsed.error.issues[0]?.message || "Invalid customer update"
      );
    }

    const updates: Record<string, unknown> = { ...parsed.data };
    if (typeof body?.archived === "boolean") {
      updates.archived = body.archived;
    }

    const updated = await CustomerModel.findOneAndUpdate(
      { _id: id, businessId: business!._id },
      { $set: updates },
      { new: true }
    );

    if (!updated) {
      throw new ApiHttpError(404, "NOT_FOUND", "Customer not found");
    }

    return apiOk({ id: updated._id.toString(), updated: true });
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
      throw new ApiHttpError(404, "NOT_FOUND", "Customer not found");
    }

    const hasInvoices = await InvoiceModel.exists({
      businessId: business!._id,
      customerId: id,
    });

    if (hasInvoices) {
      // Archive instead of destroying historical invoice referential integrity
      const archived = await CustomerModel.findOneAndUpdate(
        { _id: id, businessId: business!._id },
        { $set: { archived: true } },
        { new: true }
      );
      if (!archived) {
        throw new ApiHttpError(404, "NOT_FOUND", "Customer not found");
      }
      return apiOk({ archived: true, id });
    }

    const deleted = await CustomerModel.findOneAndDelete({
      _id: id,
      businessId: business!._id,
    });
    if (!deleted) {
      throw new ApiHttpError(404, "NOT_FOUND", "Customer not found");
    }

    return apiOk({ deleted: true, id });
  } catch (err) {
    return apiError(err);
  }
}
