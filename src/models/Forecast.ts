import mongoose, { Schema, type Document, type Model } from "mongoose";

export interface IForecastPoint {
  date: string;
  actualCashMinor?: number;
  projectedCashMinor: number;
  expectedInflowMinor: number;
  expectedOutflowMinor: number;
}

export interface IForecast extends Document {
  _id: mongoose.Types.ObjectId;
  businessId: mongoose.Types.ObjectId;
  horizonDays: 7 | 30;
  generatedAt: Date;
  openingCashMinor: number;
  projectedClosingMinor: number;
  totalExpectedInflowMinor: number;
  totalExpectedOutflowMinor: number;
  shortfallDetected: boolean;
  shortfallDate?: string;
  shortfallAmountMinor?: number;
  sufficientHistory: boolean;
  confidenceNote: string;
  points: IForecastPoint[];
  createdAt: Date;
  updatedAt: Date;
}

const ForecastPointSchema = new Schema<IForecastPoint>(
  {
    date: { type: String, required: true },
    actualCashMinor: { type: Number },
    projectedCashMinor: { type: Number, required: true },
    expectedInflowMinor: { type: Number, required: true },
    expectedOutflowMinor: { type: Number, required: true },
  },
  { _id: false }
);

const ForecastSchema = new Schema<IForecast>(
  {
    businessId: {
      type: Schema.Types.ObjectId,
      ref: "Business",
      required: true,
      index: true,
    },
    horizonDays: { type: Number, enum: [7, 30], required: true },
    generatedAt: { type: Date, required: true },
    openingCashMinor: { type: Number, required: true },
    projectedClosingMinor: { type: Number, required: true },
    totalExpectedInflowMinor: { type: Number, required: true },
    totalExpectedOutflowMinor: { type: Number, required: true },
    shortfallDetected: { type: Boolean, default: false },
    shortfallDate: { type: String },
    shortfallAmountMinor: { type: Number },
    sufficientHistory: { type: Boolean, default: false },
    confidenceNote: { type: String, required: true },
    points: { type: [ForecastPointSchema], default: [] },
  },
  { timestamps: true }
);

ForecastSchema.index({ businessId: 1, horizonDays: 1, generatedAt: -1 });

export const ForecastModel: Model<IForecast> =
  mongoose.models.Forecast ||
  mongoose.model<IForecast>("Forecast", ForecastSchema);
