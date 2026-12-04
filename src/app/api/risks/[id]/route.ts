import mongoose from "mongoose";
import { RiskAlertModel } from "@/models";
import {
  apiError,
  apiOk,
  ApiHttpError,
  requireAuthContext,
} from "@/lib/auth/context";

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { business } = await requireAuthContext();
    const { id } = await params;

    if (!mongoose.Types.ObjectId.isValid(id)) {
      throw new ApiHttpError(404, "NOT_FOUND", "Risk alert not found");
    }

    const body = await request.json();
    const resolved = Boolean(body?.resolved);

    const alert = await RiskAlertModel.findOneAndUpdate(
      { _id: id, businessId: business!._id },
      {
        $set: {
          resolved,
          resolvedAt: resolved ? new Date() : null,
        },
      },
      { new: true }
    );

    if (!alert) {
      throw new ApiHttpError(404, "NOT_FOUND", "Risk alert not found");
    }

    return apiOk({
      id: alert._id.toString(),
      resolved: alert.resolved,
      resolvedAt: alert.resolvedAt ? alert.resolvedAt.toISOString() : null,
    });
  } catch (err) {
    return apiError(err);
  }
}
