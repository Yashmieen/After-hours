import mongoose from "mongoose";
import { ProductModel } from "@/models";
import {
  apiError,
  apiOk,
  ApiHttpError,
  requireAuthContext,
} from "@/lib/auth/context";
import { evaluateProductPricing } from "@/services/pricing-recommendation.service";
import { parseDecimalToMinor } from "@/lib/utils/money";

export async function POST(request: Request) {
  try {
    const { business } = await requireAuthContext();
    const body = await request.json();

    const productId = String(body?.productId || "");
    if (!mongoose.Types.ObjectId.isValid(productId)) {
      throw new ApiHttpError(400, "VALIDATION_ERROR", "Valid productId is required");
    }

    const product = await ProductModel.findOne({
      _id: productId,
      businessId: business!._id,
    }).lean();

    if (!product) {
      throw new ApiHttpError(404, "NOT_FOUND", "Product not found");
    }

    const targetMarginPct = Number(body?.targetMarginPct || 35);
    let customTestPriceMinor: number | undefined;
    if (body?.testPrice !== undefined && body?.testPrice !== "") {
      customTestPriceMinor = parseDecimalToMinor(body.testPrice);
    }

    const baseMetrics = evaluateProductPricing(
      {
        _id: product._id.toString(),
        name: product.name,
        sku: product.sku,
        category: product.category,
        sellingPriceMinor: product.sellingPriceMinor,
        unitCostMinor: product.unitCostMinor,
        variableCostMinor: product.variableCostMinor,
        fixedCostAllocationMinor: product.fixedCostAllocationMinor,
        estimatedMonthlyUnits: product.estimatedMonthlyUnits,
      },
      { targetMarginPct }
    );

    const simulatedMetrics =
      customTestPriceMinor !== undefined
        ? evaluateProductPricing(
            {
              _id: product._id.toString(),
              name: product.name,
              sku: product.sku,
              category: product.category,
              sellingPriceMinor: product.sellingPriceMinor,
              unitCostMinor: product.unitCostMinor,
              variableCostMinor: product.variableCostMinor,
              fixedCostAllocationMinor: product.fixedCostAllocationMinor,
              estimatedMonthlyUnits: product.estimatedMonthlyUnits,
            },
            { targetMarginPct, customTestPriceMinor }
          )
        : null;

    return apiOk({
      currency: business!.currency,
      current: baseMetrics,
      simulated: simulatedMetrics,
    });
  } catch (err) {
    return apiError(err);
  }
}
