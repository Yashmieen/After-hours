import mongoose, { Schema, type Document, type Model } from "mongoose";

export interface ISettings extends Document {
  _id: mongoose.Types.ObjectId;
  businessId: mongoose.Types.ObjectId;
  taxRateDefaultBps: number;
  lowCashThresholdMinor: number;
  expenseSpikeThresholdPct: number;
  revenueDropThresholdPct: number;
  overdueReminderDays: number;
  notificationsEnabled: boolean;
  emailAlertsEnabled: boolean;
  aiProvider: "auto" | "gemini" | "deterministic";
  aiModel: string;
  createdAt: Date;
  updatedAt: Date;
}

const SettingsSchema = new Schema<ISettings>(
  {
    businessId: {
      type: Schema.Types.ObjectId,
      ref: "Business",
      required: true,
      unique: true,
    },
    taxRateDefaultBps: { type: Number, min: 0, max: 5000, default: 1800 },
    lowCashThresholdMinor: { type: Number, min: 0, default: 2000000 }, // ₹20,000
    expenseSpikeThresholdPct: { type: Number, min: 1, max: 200, default: 15 },
    revenueDropThresholdPct: { type: Number, min: 1, max: 99, default: 15 },
    overdueReminderDays: { type: Number, min: 0, max: 90, default: 1 },
    notificationsEnabled: { type: Boolean, default: true },
    emailAlertsEnabled: { type: Boolean, default: false },
    aiProvider: {
      type: String,
      enum: ["auto", "gemini", "deterministic"],
      default: "auto",
    },
    aiModel: { type: String, default: "gemini-3.5-flash-lite" },
  },
  { timestamps: true }
);

export const SettingsModel: Model<ISettings> =
  mongoose.models.Settings ||
  mongoose.model<ISettings>("Settings", SettingsSchema);
