import mongoose, { Schema, type Document, type Model } from "mongoose";

export interface IBusiness extends Document {
  _id: mongoose.Types.ObjectId;
  userId: mongoose.Types.ObjectId;
  name: string;
  businessType: string;
  industry: string;
  country: string;
  currency: string;
  financialYearStartMonth: number;
  initialCashMinor: number;
  monthlyRevenueEstimateMinor: number;
  employeeCount: number;
  onboardingCompleted: boolean;
  createdAt: Date;
  updatedAt: Date;
}

const BusinessSchema = new Schema<IBusiness>(
  {
    userId: {
      type: Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },
    name: { type: String, required: true, trim: true, maxlength: 160 },
    businessType: { type: String, required: true, trim: true, default: "Services" },
    industry: { type: String, required: true, trim: true, default: "Technology" },
    country: { type: String, required: true, trim: true, default: "India" },
    currency: { type: String, required: true, trim: true, default: "INR" },
    financialYearStartMonth: { type: Number, min: 1, max: 12, default: 4 },
    initialCashMinor: { type: Number, required: true, default: 0 },
    monthlyRevenueEstimateMinor: { type: Number, required: true, default: 0 },
    employeeCount: { type: Number, min: 0, default: 1 },
    onboardingCompleted: { type: Boolean, default: false },
  },
  { timestamps: true }
);

export const BusinessModel: Model<IBusiness> =
  mongoose.models.Business ||
  mongoose.model<IBusiness>("Business", BusinessSchema);
