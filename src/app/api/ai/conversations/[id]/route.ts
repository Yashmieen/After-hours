import mongoose from "mongoose";
import { ConversationModel, MessageModel } from "@/models";
import {
  apiError,
  apiOk,
  ApiHttpError,
  requireAuthContext,
} from "@/lib/auth/context";

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { user, business } = await requireAuthContext();
    const { id } = await params;

    if (!mongoose.Types.ObjectId.isValid(id)) {
      throw new ApiHttpError(404, "NOT_FOUND", "Conversation not found");
    }

    const conversation = await ConversationModel.findOne({
      _id: id,
      businessId: business!._id,
      userId: user._id,
    }).lean();

    if (!conversation) {
      throw new ApiHttpError(404, "NOT_FOUND", "Conversation not found");
    }

    const messages = await MessageModel.find({
      conversationId: conversation._id,
      businessId: business!._id,
    })
      .sort({ createdAt: 1 })
      .lean();

    return apiOk({
      conversation: {
        id: conversation._id.toString(),
        title: conversation.title,
        lastMessageAt: new Date(conversation.lastMessageAt).toISOString(),
      },
      messages: messages.map((m) => ({
        id: m._id.toString(),
        role: m.role,
        content: m.content,
        structuredFacts: m.structuredFacts,
        sourceReferences: m.sourceReferences,
        mode: m.mode,
        createdAt: new Date(m.createdAt).toISOString(),
      })),
    });
  } catch (err) {
    return apiError(err);
  }
}

export async function DELETE(
  _request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { user, business } = await requireAuthContext();
    const { id } = await params;

    if (!mongoose.Types.ObjectId.isValid(id)) {
      throw new ApiHttpError(404, "NOT_FOUND", "Conversation not found");
    }

    const deleted = await ConversationModel.findOneAndDelete({
      _id: id,
      businessId: business!._id,
      userId: user._id,
    });

    if (!deleted) {
      throw new ApiHttpError(404, "NOT_FOUND", "Conversation not found");
    }

    await MessageModel.deleteMany({
      conversationId: deleted._id,
      businessId: business!._id,
    });

    return apiOk({ deleted: true, id });
  } catch (err) {
    return apiError(err);
  }
}
