import { ConversationModel } from "@/models";
import { apiError, apiOk, requireAuthContext } from "@/lib/auth/context";

export async function GET() {
  try {
    const { user, business } = await requireAuthContext();
    const conversations = await ConversationModel.find({
      businessId: business!._id,
      userId: user._id,
    })
      .sort({ lastMessageAt: -1 })
      .limit(30)
      .lean();

    return apiOk({
      conversations: conversations.map((c) => ({
        id: c._id.toString(),
        title: c.title,
        lastMessageAt: new Date(c.lastMessageAt).toISOString(),
      })),
    });
  } catch (err) {
    return apiError(err);
  }
}
