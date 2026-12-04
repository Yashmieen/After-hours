import mongoose, { Schema, type Document, type Model } from "mongoose";

export type RiskLevel = "low" | "medium" | "high";

export interface IRiskAlert extends Document {
  _id: mongoose.Types.ObjectId;
  businessId: mongoose.Types.ObjectId;
  alertKey: string;
  title: string;
  description: string;
  level: RiskLevel;
  category: string;
  supportingData: Record<string, unknown>;
  detectedAt: Date;
  recommendedAction: string;
  resolved: boolean;
  resolvedAt?: Date;
  createdAt: Date;
  updatedAt: Date;
}

const RiskAlertSchema = new Schema<IRiskAlert>(
  {
    businessId: {
      type: Schema.Types.ObjectId,
      ref: "Business",
      required: true,
      index: true,
    },
    alertKey: { type: String, required: true, trim: true },
    title: { type: String, required: true, trim: true, maxlength: 200 },
    description: { type: String, required: true, trim: true, maxlength: 1000 },
    level: { type: String, enum: ["low", "medium", "high"], required: true },
    category: { type: String, required: true, trim: true },
    supportingData: { type: Schema.Types.Mixed, default: {} },
    detectedAt: { type: Date, required: true },
    recommendedAction: { type: String, required: true, maxlength: 500 },
    resolved: { type: Boolean, default: false, index: true },
    resolvedAt: { type: Date },
  },
  { timestamps: true }
);

RiskAlertSchema.index({ businessId: 1, alertKey: 1 }, { unique: true });

export const RiskAlertModel: Model<IRiskAlert> =
  mongoose.models.RiskAlert ||
  mongoose.model<IRiskAlert>("RiskAlert", RiskAlertSchema);
