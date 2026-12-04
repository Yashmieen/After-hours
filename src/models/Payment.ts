import mongoose, { Schema, type Document, type Model } from "mongoose";
import type { PaymentMethodType } from "@/models/Transaction";

export interface IPayment extends Document {
  _id: mongoose.Types.ObjectId;
  businessId: mongoose.Types.ObjectId;
  invoiceId: mongoose.Types.ObjectId;
  customerId: mongoose.Types.ObjectId;
  transactionId?: mongoose.Types.ObjectId;
  amountMinor: number;
  paymentDate: Date;
  paymentMethod: PaymentMethodType;
  referenceNumber?: string;
  notes?: string;
  createdAt: Date;
  updatedAt: Date;
}

const PaymentSchema = new Schema<IPayment>(
  {
    businessId: {
      type: Schema.Types.ObjectId,
      ref: "Business",
      required: true,
      index: true,
    },
    invoiceId: {
      type: Schema.Types.ObjectId,
      ref: "Invoice",
      required: true,
      index: true,
    },
    customerId: {
      type: Schema.Types.ObjectId,
      ref: "Customer",
      required: true,
      index: true,
    },
    transactionId: { type: Schema.Types.ObjectId, ref: "Transaction" },
    amountMinor: { type: Number, required: true, min: 1 },
    paymentDate: { type: Date, required: true, index: true },
    paymentMethod: {
      type: String,
      enum: ["bank_transfer", "upi", "card", "cash", "cheque", "other"],
      default: "bank_transfer",
    },
    referenceNumber: { type: String, trim: true, maxlength: 80 },
    notes: { type: String, trim: true, maxlength: 500 },
  },
  { timestamps: true }
);

export const PaymentModel: Model<IPayment> =
  mongoose.models.Payment || mongoose.model<IPayment>("Payment", PaymentSchema);
