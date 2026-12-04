import mongoose, { Schema, type Document, type Model } from "mongoose";
import type { PaymentMethodType } from "@/models/Transaction";

export type RecurrenceFrequency =
  | "weekly"
  | "monthly"
  | "quarterly"
  | "yearly";

export interface IRecurringTransaction extends Document {
  _id: mongoose.Types.ObjectId;
  businessId: mongoose.Types.ObjectId;
  createdBy: mongoose.Types.ObjectId;
  type: "income" | "expense";
  amountMinor: number;
  currency: string;
  category: string;
  description: string;
  paymentMethod: PaymentMethodType;
  frequency: RecurrenceFrequency;
  nextRunDate: Date;
  isActive: boolean;
  lastRunKey?: string;
  createdAt: Date;
  updatedAt: Date;
}

const RecurringTransactionSchema = new Schema<IRecurringTransaction>(
  {
    businessId: {
      type: Schema.Types.ObjectId,
      ref: "Business",
      required: true,
      index: true,
    },
    createdBy: { type: Schema.Types.ObjectId, ref: "User", required: true },
    type: { type: String, enum: ["income", "expense"], required: true },
    amountMinor: { type: Number, required: true, min: 1 },
    currency: { type: String, required: true, default: "INR" },
    category: { type: String, required: true, trim: true },
    description: { type: String, required: true, trim: true, maxlength: 240 },
    paymentMethod: {
      type: String,
      enum: ["bank_transfer", "upi", "card", "cash", "cheque", "other"],
      default: "bank_transfer",
    },
    frequency: {
      type: String,
      enum: ["weekly", "monthly", "quarterly", "yearly"],
      required: true,
      default: "monthly",
    },
    nextRunDate: { type: Date, required: true, index: true },
    isActive: { type: Boolean, default: true },
    lastRunKey: { type: String },
  },
  { timestamps: true }
);

export const RecurringTransactionModel: Model<IRecurringTransaction> =
  mongoose.models.RecurringTransaction ||
  mongoose.model<IRecurringTransaction>(
    "RecurringTransaction",
    RecurringTransactionSchema
  );
