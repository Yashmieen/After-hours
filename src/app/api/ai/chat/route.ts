import mongoose from "mongoose";
import { ConversationModel, MessageModel } from "@/models";
import {
  apiError,
  apiOk,
  ApiHttpError,
  requireAuthContext,
} from "@/lib/auth/context";
import { buildBusinessSnapshot } from "@/services/business-snapshot.service";
import { answerCFOQuestion } from "@/services/ai-cfo-assistant.service";
import { checkRateLimit } from "@/lib/utils/rate-limit";

export async function POST(request: Request) {
  try {
    const { user, business } = await requireAuthContext();
    const rl = checkRateLimit(`ai_chat:${user._id.toString()}`, 30, 60_000);
    if (!rl.allowed) {
      throw new ApiHttpError(
        429,
        "RATE_LIMITED",
        "Too many assistant requests. Please pause briefly."
      );
    }
    const body = await request.json();
    const message = String(body?.message || "").trim();
    const conversationIdParam = body?.conversationId
      ? String(body.conversationId)
      : undefined;

    if (!message || message.length < 2) {
      throw new ApiHttpError(
        400,
        "VALIDATION_ERROR",
        "Please enter a financial question"
      );
    }

    let conversation = null;
    if (conversationIdParam) {
      if (!mongoose.Types.ObjectId.isValid(conversationIdParam)) {
        throw new ApiHttpError(404, "NOT_FOUND", "Conversation not found");
      }
      conversation = await ConversationModel.findOne({
        _id: conversationIdParam,
        businessId: business!._id,
        userId: user._id,
      });
      if (!conversation) {
        throw new ApiHttpError(404, "NOT_FOUND", "Conversation not found");
      }
    } else {
      conversation = await ConversationModel.create({
        businessId: business!._id,
        userId: user._id,
        title: message.slice(0, 72),
        lastMessageAt: new Date(),
      });
    }

    const priorMessages = await MessageModel.find({
      conversationId: conversation._id,
      businessId: business!._id,
    })
      .sort({ createdAt: 1 })
      .limit(12)
      .lean();

    await MessageModel.create({
      businessId: business!._id,
      conversationId: conversation._id,
      role: "user",
      content: message,
      structuredFacts: [],
      sourceReferences: [],
      mode: "deterministic",
    });

    const snapshot = await buildBusinessSnapshot({
      business: business!,
      syncAlerts: false,
    });

    const reply = await answerCFOQuestion({
      question: message,
      snapshot,
      history: priorMessages.map((m) => ({
        role: m.role,
        content: m.content,
      })),
    });

    const assistantMsg = await MessageModel.create({
      businessId: business!._id,
      conversationId: conversation._id,
      role: "assistant",
      content: reply.content,
      structuredFacts: reply.structuredFacts,
      sourceReferences: reply.sourceReferences,
      mode: reply.mode,
    });

    conversation.lastMessageAt = new Date();
    await conversation.save();

    return apiOk({
      conversationId: conversation._id.toString(),
      conversationTitle: conversation.title,
      message: {
        id: assistantMsg._id.toString(),
        role: assistantMsg.role,
        content: assistantMsg.content,
        structuredFacts: assistantMsg.structuredFacts,
        sourceReferences: assistantMsg.sourceReferences,
        mode: assistantMsg.mode,
        createdAt: assistantMsg.createdAt.toISOString(),
      },
    });
  } catch (err) {
    return apiError(err);
  }
}
