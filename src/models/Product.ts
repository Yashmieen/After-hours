import mongoose, { Schema, type Document, type Model } from "mongoose";

export interface IProduct extends Document {
  _id: mongoose.Types.ObjectId;
  businessId: mongoose.Types.ObjectId;
  name: string;
  sku: string;
  category: string;
  sellingPriceMinor: number;
  unitCostMinor: number;
  variableCostMinor: number;
  fixedCostAllocationMinor: number;
  estimatedMonthlyUnits: number;
  isActive: boolean;
  createdAt: Date;
  updatedAt: Date;
}

const ProductSchema = new Schema<IProduct>(
  {
    businessId: {
      type: Schema.Types.ObjectId,
      ref: "Business",
      required: true,
      index: true,
    },
    name: { type: String, required: true, trim: true, maxlength: 140 },
    sku: { type: String, required: true, trim: true, maxlength: 60 },
    category: { type: String, required: true, trim: true, maxlength: 80 },
    sellingPriceMinor: { type: Number, required: true, min: 0 },
    unitCostMinor: { type: Number, required: true, min: 0 },
    variableCostMinor: { type: Number, required: true, min: 0, default: 0 },
    fixedCostAllocationMinor: {
      type: Number,
      required: true,
      min: 0,
      default: 0,
    },
    estimatedMonthlyUnits: { type: Number, min: 0, default: 10 },
    isActive: { type: Boolean, default: true },
  },
  { timestamps: true }
);

ProductSchema.index({ businessId: 1, sku: 1 }, { unique: true });

export const ProductModel: Model<IProduct> =
  mongoose.models.Product || mongoose.model<IProduct>("Product", ProductSchema);
