import mongoose, { Schema, type Document, type Model } from "mongoose";

export interface INotification extends Document {
  _id: mongoose.Types.ObjectId;
  businessId: mongoose.Types.ObjectId;
  notifKey: string;
  type:
    | "upcoming_payment"
    | "overdue_invoice"
    | "low_cash"
    | "unusual_expense"
    | "forecast_shortage"
    | "recommendation";
  title: string;
  message: string;
  severity: "info" | "warning" | "danger" | "success";
  read: boolean;
  link?: string;
  createdAt: Date;
  updatedAt: Date;
}

const NotificationSchema = new Schema<INotification>(
  {
    businessId: {
      type: Schema.Types.ObjectId,
      ref: "Business",
      required: true,
      index: true,
    },
    notifKey: { type: String, required: true },
    type: {
      type: String,
      enum: [
        "upcoming_payment",
        "overdue_invoice",
        "low_cash",
        "unusual_expense",
        "forecast_shortage",
        "recommendation",
      ],
      required: true,
    },
    title: { type: String, required: true, maxlength: 180 },
    message: { type: String, required: true, maxlength: 600 },
    severity: {
      type: String,
      enum: ["info", "warning", "danger", "success"],
      default: "info",
    },
    read: { type: Boolean, default: false, index: true },
    link: { type: String },
  },
  { timestamps: true }
);

NotificationSchema.index({ businessId: 1, notifKey: 1 }, { unique: true });

export const NotificationModel: Model<INotification> =
  mongoose.models.Notification ||
  mongoose.model<INotification>("Notification", NotificationSchema);
