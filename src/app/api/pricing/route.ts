import { ProductModel } from "@/models";
import {
  apiError,
  apiOk,
  ApiHttpError,
  requireAuthContext,
} from "@/lib/auth/context";
import { productCreateSchema } from "@/lib/validations/schemas";
import { evaluateProductPricing } from "@/services/pricing-recommendation.service";

export async function GET(request: Request) {
  try {
    const { business } = await requireAuthContext();
    const { searchParams } = new URL(request.url);
    const targetMarginPct = Math.min(
      85,
      Math.max(5, Number(searchParams.get("targetMargin") || 35))
    );

    const products = await ProductModel.find({
      businessId: business!._id,
      isActive: true,
    })
      .sort({ createdAt: -1 })
      .lean();

    const evaluated = products.map((p) =>
      evaluateProductPricing(
        {
          _id: p._id.toString(),
          name: p.name,
          sku: p.sku,
          category: p.category,
          sellingPriceMinor: p.sellingPriceMinor,
          unitCostMinor: p.unitCostMinor,
          variableCostMinor: p.variableCostMinor,
          fixedCostAllocationMinor: p.fixedCostAllocationMinor,
          estimatedMonthlyUnits: p.estimatedMonthlyUnits,
        },
        { targetMarginPct }
      )
    );

    return apiOk({
      currency: business!.currency,
      targetMarginPct,
      products: evaluated,
    });
  } catch (err) {
    return apiError(err);
  }
}

export async function POST(request: Request) {
  try {
    const { business } = await requireAuthContext();
    const body = await request.json();
    const parsed = productCreateSchema.safeParse(body);
    if (!parsed.success) {
      throw new ApiHttpError(
        400,
        "VALIDATION_ERROR",
        parsed.error.issues[0]?.message || "Invalid product details",
        parsed.error.flatten()
      );
    }

    const d = parsed.data;
    const existing = await ProductModel.findOne({
      businessId: business!._id,
      sku: d.sku,
    });
    if (existing) {
      throw new ApiHttpError(
        409,
        "DUPLICATE_SKU",
        `A product with SKU "${d.sku}" already exists`
      );
    }

    const product = await ProductModel.create({
      businessId: business!._id,
      name: d.name,
      sku: d.sku,
      category: d.category,
      sellingPriceMinor: d.sellingPrice,
      unitCostMinor: d.unitCost,
      variableCostMinor: d.variableCost,
      fixedCostAllocationMinor: d.fixedCostAllocation,
      estimatedMonthlyUnits: d.estimatedMonthlyUnits,
      isActive: true,
    });

    const evaluated = evaluateProductPricing({
      _id: product._id.toString(),
      name: product.name,
      sku: product.sku,
      category: product.category,
      sellingPriceMinor: product.sellingPriceMinor,
      unitCostMinor: product.unitCostMinor,
      variableCostMinor: product.variableCostMinor,
      fixedCostAllocationMinor: product.fixedCostAllocationMinor,
      estimatedMonthlyUnits: product.estimatedMonthlyUnits,
    });

    return apiOk(evaluated, 201);
  } catch (err) {
    return apiError(err);
  }
}
