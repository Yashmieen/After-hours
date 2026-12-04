import mongoose, { Schema, type Document, type Model } from "mongoose";

export type InvoiceStatus =
  | "draft"
  | "sent"
  | "partially_paid"
  | "paid"
  | "overdue"
  | "cancelled";

export interface IInvoiceItem {
  productId?: mongoose.Types.ObjectId;
  description: string;
  quantity: number;
  unitPriceMinor: number;
  discountMinor: number;
  taxRateBps: number;
  lineSubtotalMinor: number;
  lineTaxMinor: number;
  lineTotalMinor: number;
}

export interface IInvoiceItemDoc extends IInvoiceItem, Document {
  businessId: mongoose.Types.ObjectId;
  invoiceId: mongoose.Types.ObjectId;
}

const invoiceItemFields = {
  productId: { type: Schema.Types.ObjectId, ref: "Product" },
  description: { type: String, required: true, trim: true, maxlength: 240 },
  quantity: { type: Number, required: true, min: 0.01 },
  unitPriceMinor: { type: Number, required: true, min: 0 },
  discountMinor: { type: Number, required: true, min: 0, default: 0 },
  taxRateBps: { type: Number, required: true, min: 0, max: 10000, default: 0 },
  lineSubtotalMinor: { type: Number, required: true, min: 0 },
  lineTaxMinor: { type: Number, required: true, min: 0 },
  lineTotalMinor: { type: Number, required: true, min: 0 },
};

export const InvoiceItemSubSchema = new Schema<IInvoiceItem>(
  invoiceItemFields,
  { _id: true }
);

const InvoiceItemCollectionSchema = new Schema<IInvoiceItemDoc>(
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
    ...invoiceItemFields,
  },
  { timestamps: true }
);

export const InvoiceItemModel: Model<IInvoiceItemDoc> =
  mongoose.models.InvoiceItem ||
  mongoose.model<IInvoiceItemDoc>("InvoiceItem", InvoiceItemCollectionSchema);

export interface IInvoice extends Document {
  _id: mongoose.Types.ObjectId;
  businessId: mongoose.Types.ObjectId;
  customerId: mongoose.Types.ObjectId;
  invoiceNumber: string;
  issueDate: Date;
  dueDate: Date;
  status: InvoiceStatus;
  currency: string;
  items: IInvoiceItem[];
  subtotalMinor: number;
  discountTotalMinor: number;
  taxTotalMinor: number;
  totalMinor: number;
  paidMinor: number;
  notes?: string;
  createdAt: Date;
  updatedAt: Date;
}

const InvoiceSchema = new Schema<IInvoice>(
  {
    businessId: {
      type: Schema.Types.ObjectId,
      ref: "Business",
      required: true,
      index: true,
    },
    customerId: {
      type: Schema.Types.ObjectId,
      ref: "Customer",
      required: true,
      index: true,
    },
    invoiceNumber: { type: String, required: true, trim: true, maxlength: 60 },
    issueDate: { type: Date, required: true },
    dueDate: { type: Date, required: true, index: true },
    status: {
      type: String,
      enum: ["draft", "sent", "partially_paid", "paid", "overdue", "cancelled"],
      default: "draft",
      index: true,
    },
    currency: { type: String, required: true, default: "INR" },
    items: { type: [InvoiceItemSubSchema], required: true },
    subtotalMinor: { type: Number, required: true, min: 0 },
    discountTotalMinor: { type: Number, required: true, min: 0, default: 0 },
    taxTotalMinor: { type: Number, required: true, min: 0, default: 0 },
    totalMinor: { type: Number, required: true, min: 0 },
    paidMinor: { type: Number, required: true, min: 0, default: 0 },
    notes: { type: String, trim: true, maxlength: 1000 },
  },
  { timestamps: true }
);

InvoiceSchema.index({ businessId: 1, invoiceNumber: 1 }, { unique: true });
InvoiceSchema.index({ businessId: 1, status: 1, dueDate: 1 });

export const InvoiceModel: Model<IInvoice> =
  mongoose.models.Invoice || mongoose.model<IInvoice>("Invoice", InvoiceSchema);
