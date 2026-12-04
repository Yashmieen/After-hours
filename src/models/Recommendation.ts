import mongoose, { Schema, type Document, type Model } from "mongoose";

export interface IRecommendation extends Document {
  _id: mongoose.Types.ObjectId;
  businessId: mongoose.Types.ObjectId;
  recKey: string;
  title: string;
  description: string;
  impact: string;
  category: string;
  priority: "low" | "medium" | "high";
  dismissed: boolean;
  createdAt: Date;
  updatedAt: Date;
}

const RecommendationSchema = new Schema<IRecommendation>(
  {
    businessId: {
      type: Schema.Types.ObjectId,
      ref: "Business",
      required: true,
      index: true,
    },
    recKey: { type: String, required: true },
    title: { type: String, required: true, maxlength: 200 },
    description: { type: String, required: true, maxlength: 1000 },
    impact: { type: String, required: true, maxlength: 300 },
    category: { type: String, required: true },
    priority: {
      type: String,
      enum: ["low", "medium", "high"],
      default: "medium",
    },
    dismissed: { type: Boolean, default: false },
  },
  { timestamps: true }
);

RecommendationSchema.index({ businessId: 1, recKey: 1 }, { unique: true });

export const RecommendationModel: Model<IRecommendation> =
  mongoose.models.Recommendation ||
  mongoose.model<IRecommendation>("Recommendation", RecommendationSchema);
