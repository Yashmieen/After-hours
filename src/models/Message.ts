import mongoose, { Schema, type Document, type Model } from "mongoose";

export interface IMessageFact {
  label: string;
  value: string;
}

export interface IMessage extends Document {
  _id: mongoose.Types.ObjectId;
  businessId: mongoose.Types.ObjectId;
  conversationId: mongoose.Types.ObjectId;
  role: "user" | "assistant";
  content: string;
  structuredFacts: IMessageFact[];
  sourceReferences: string[];
  mode: "llm" | "deterministic";
  createdAt: Date;
  updatedAt: Date;
}

const MessageSchema = new Schema<IMessage>(
  {
    businessId: {
      type: Schema.Types.ObjectId,
      ref: "Business",
      required: true,
      index: true,
    },
    conversationId: {
      type: Schema.Types.ObjectId,
      ref: "Conversation",
      required: true,
      index: true,
    },
    role: { type: String, enum: ["user", "assistant"], required: true },
    content: { type: String, required: true },
    structuredFacts: {
      type: [{ label: String, value: String }],
      default: [],
    },
    sourceReferences: { type: [String], default: [] },
    mode: {
      type: String,
      enum: ["llm", "deterministic"],
      default: "deterministic",
    },
  },
  { timestamps: true }
);

export const MessageModel: Model<IMessage> =
  mongoose.models.Message || mongoose.model<IMessage>("Message", MessageSchema);
