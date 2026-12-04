import mongoose, { Schema, type Document, type Model } from "mongoose";

export type TransactionType =
  | "income"
  | "expense"
  | "transfer"
  | "refund"
  | "adjustment";

export type PaymentMethodType =
  | "bank_transfer"
  | "upi"
  | "card"
  | "cash"
  | "cheque"
  | "other";

export interface ITransaction extends Document {
  _id: mongoose.Types.ObjectId;
  businessId: mongoose.Types.ObjectId;
  createdBy: mongoose.Types.ObjectId;
  type: TransactionType;
  amountMinor: number;
  currency: string;
  category: string;
  description: string;
  date: Date;
  paymentMethod: PaymentMethodType;
  referenceNumber?: string;
  notes?: string;
  attachmentUrl?: string;
  invoiceId?: mongoose.Types.ObjectId;
  customerId?: mongoose.Types.ObjectId;
  productId?: mongoose.Types.ObjectId;
  recurringId?: mongoose.Types.ObjectId;
  recurringOccurrenceKey?: string;
  createdAt: Date;
  updatedAt: Date;
}

const TransactionSchema = new Schema<ITransaction>(
  {
    businessId: {
      type: Schema.Types.ObjectId,
      ref: "Business",
      required: true,
      index: true,
    },
    createdBy: {
      type: Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },
    type: {
      type: String,
      enum: ["income", "expense", "transfer", "refund", "adjustment"],
      required: true,
      index: true,
    },
    amountMinor: {
      type: Number,
      required: true,
      min: 1,
      validate: {
        validator: Number.isInteger,
        message: "amountMinor must be an integer",
      },
    },
    currency: { type: String, required: true, default: "INR" },
    category: { type: String, required: true, trim: true, maxlength: 80 },
    description: { type: String, required: true, trim: true, maxlength: 240 },
    date: { type: Date, required: true, index: true },
    paymentMethod: {
      type: String,
      enum: ["bank_transfer", "upi", "card", "cash", "cheque", "other"],
      default: "bank_transfer",
    },
    referenceNumber: { type: String, trim: true, maxlength: 80 },
    notes: { type: String, trim: true, maxlength: 1000 },
    attachmentUrl: { type: String, trim: true, maxlength: 500 },
    invoiceId: { type: Schema.Types.ObjectId, ref: "Invoice" },
    customerId: { type: Schema.Types.ObjectId, ref: "Customer", index: true },
    productId: { type: Schema.Types.ObjectId, ref: "Product" },
    recurringId: { type: Schema.Types.ObjectId, ref: "RecurringTransaction" },
    recurringOccurrenceKey: { type: String, trim: true },
  },
  { timestamps: true }
);

TransactionSchema.index({ businessId: 1, date: -1 });
TransactionSchema.index({ businessId: 1, type: 1, date: -1 });
TransactionSchema.index(
  { businessId: 1, recurringOccurrenceKey: 1 },
  {
    unique: true,
    partialFilterExpression: { recurringOccurrenceKey: { $type: "string" } },
  }
);

export const TransactionModel: Model<ITransaction> =
  mongoose.models.Transaction ||
  mongoose.model<ITransaction>("Transaction", TransactionSchema);
