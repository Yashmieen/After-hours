import mongoose from "mongoose";
import { ProductModel } from "@/models";
import {
  apiError,
  apiOk,
  ApiHttpError,
  requireAuthContext,
} from "@/lib/auth/context";
import { productCreateSchema } from "@/lib/validations/schemas";

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { business } = await requireAuthContext();
    const { id } = await params;

    if (!mongoose.Types.ObjectId.isValid(id)) {
      throw new ApiHttpError(404, "NOT_FOUND", "Product not found");
    }

    const body = await request.json();
    const parsed = productCreateSchema.partial().safeParse(body);
    if (!parsed.success) {
      throw new ApiHttpError(
        400,
        "VALIDATION_ERROR",
        parsed.error.issues[0]?.message || "Invalid product data"
      );
    }

    const updates: Record<string, unknown> = {};
    const d = parsed.data;
    if (d.name !== undefined) updates.name = d.name;
    if (d.sku !== undefined) updates.sku = d.sku;
    if (d.category !== undefined) updates.category = d.category;
    if (d.sellingPrice !== undefined) updates.sellingPriceMinor = d.sellingPrice;
    if (d.unitCost !== undefined) updates.unitCostMinor = d.unitCost;
    if (d.variableCost !== undefined) updates.variableCostMinor = d.variableCost;
    if (d.fixedCostAllocation !== undefined)
      updates.fixedCostAllocationMinor = d.fixedCostAllocation;
    if (d.estimatedMonthlyUnits !== undefined)
      updates.estimatedMonthlyUnits = d.estimatedMonthlyUnits;

    const updated = await ProductModel.findOneAndUpdate(
      { _id: id, businessId: business!._id },
      { $set: updates },
      { new: true }
    );

    if (!updated) {
      throw new ApiHttpError(404, "NOT_FOUND", "Product not found");
    }

    return apiOk({ id: updated._id.toString(), updated: true });
  } catch (err) {
    return apiError(err);
  }
}

export async function DELETE(
  _request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { business } = await requireAuthContext();
    const { id } = await params;

    if (!mongoose.Types.ObjectId.isValid(id)) {
      throw new ApiHttpError(404, "NOT_FOUND", "Product not found");
    }

    const deleted = await ProductModel.findOneAndDelete({
      _id: id,
      businessId: business!._id,
    });

    if (!deleted) {
      throw new ApiHttpError(404, "NOT_FOUND", "Product not found");
    }

    return apiOk({ deleted: true, id });
  } catch (err) {
    return apiError(err);
  }
}
