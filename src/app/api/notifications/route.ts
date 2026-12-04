import mongoose from "mongoose";
import { NotificationModel } from "@/models";
import { apiError, apiOk, requireAuthContext } from "@/lib/auth/context";

export async function GET() {
  try {
    const { business } = await requireAuthContext();
    const notifications = await NotificationModel.find({
      businessId: business!._id,
    })
      .sort({ read: 1, createdAt: -1 })
      .limit(40)
      .lean();

    const unreadCount = notifications.filter((n) => !n.read).length;

    return apiOk({
      unreadCount,
      notifications: notifications.map((n) => ({
        id: n._id.toString(),
        type: n.type,
        title: n.title,
        message: n.message,
        severity: n.severity,
        read: n.read,
        link: n.link || "/dashboard",
        createdAt: new Date(n.createdAt).toISOString(),
      })),
    });
  } catch (err) {
    return apiError(err);
  }
}

export async function PATCH(request: Request) {
  try {
    const { business } = await requireAuthContext();
    const body = await request.json();

    if (body?.markAllRead) {
      await NotificationModel.updateMany(
        { businessId: business!._id, read: false },
        { $set: { read: true } }
      );
      return apiOk({ updatedAll: true });
    }

    if (body?.id && mongoose.Types.ObjectId.isValid(String(body.id))) {
      await NotificationModel.updateOne(
        { _id: body.id, businessId: business!._id },
        { $set: { read: Boolean(body.read ?? true) } }
      );
      return apiOk({ updated: true, id: String(body.id) });
    }

    return apiOk({ updated: false });
  } catch (err) {
    return apiError(err);
  }
}
