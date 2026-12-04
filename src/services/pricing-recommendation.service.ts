import { safeMarginPct } from "@/lib/utils/money";

export interface PricingProductInput {
  _id?: string;
  name: string;
  sku: string;
  category: string;
  sellingPriceMinor: number;
  unitCostMinor: number;
  variableCostMinor: number;
  fixedCostAllocationMinor: number;
  estimatedMonthlyUnits: number;
}

export interface PricingMetrics {
  productId?: string;
  name: string;
  sku: string;
  category: string;
  hasValidCostData: boolean;
  missingDataReason?: string;
  sellingPriceMinor: number;
  totalVariableCostPerUnitMinor: number;
  grossProfitPerUnitMinor: number;
  grossMarginPct: number;
  markupPct: number;
  breakEvenUnits: number | null;
  breakEvenNote: string;
  recommendedPriceMinor: number | null;
  recommendedMarginPct: number | null;
  estimatedMonthlyProfitMinor: number;
  estimatedAdditionalMonthlyProfitMinor: number | null;
  targetMarginPct: number;
  assumptions: string[];
}

export function evaluateProductPricing(
  product: PricingProductInput,
  options?: { targetMarginPct?: number; customTestPriceMinor?: number }
): PricingMetrics {
  const targetMarginPct = options?.targetMarginPct ?? 35;
  const sellingPriceMinor = Math.round(
    options?.customTestPriceMinor ?? product.sellingPriceMinor
  );
  const unitCostMinor = Math.round(product.unitCostMinor);
  const variableCostMinor = Math.round(product.variableCostMinor);
  const fixedCostAllocationMinor = Math.round(product.fixedCostAllocationMinor);
  const estimatedMonthlyUnits = Math.max(0, product.estimatedMonthlyUnits);

  const totalVariableCostPerUnitMinor = unitCostMinor + variableCostMinor;

  if (sellingPriceMinor <= 0 || totalVariableCostPerUnitMinor <= 0) {
    return {
      productId: product._id ? String(product._id) : undefined,
      name: product.name,
      sku: product.sku,
      category: product.category,
      hasValidCostData: false,
      missingDataReason:
        sellingPriceMinor <= 0
          ? "Selling price must be greater than zero to compute pricing metrics."
          : "Unit/variable cost is missing (0). Enter unit cost data before generating pricing recommendations.",
      sellingPriceMinor,
      totalVariableCostPerUnitMinor,
      grossProfitPerUnitMinor: 0,
      grossMarginPct: 0,
      markupPct: 0,
      breakEvenUnits: null,
      breakEvenNote: "Requires positive contribution margin and cost inputs.",
      recommendedPriceMinor: null,
      recommendedMarginPct: null,
      estimatedMonthlyProfitMinor: 0,
      estimatedAdditionalMonthlyProfitMinor: null,
      targetMarginPct,
      assumptions: [
        "Pricing recommendations are withheld when selling price or variable cost inputs are missing.",
      ],
    };
  }

  const grossProfitPerUnitMinor =
    sellingPriceMinor - totalVariableCostPerUnitMinor;
  const grossMarginPct = safeMarginPct(
    grossProfitPerUnitMinor,
    sellingPriceMinor
  );
  const markupPct = safeMarginPct(
    grossProfitPerUnitMinor,
    totalVariableCostPerUnitMinor
  );

  let breakEvenUnits: number | null = null;
  let breakEvenNote = "";

  if (fixedCostAllocationMinor === 0) {
    breakEvenUnits = 0;
    breakEvenNote = "No fixed cost allocated to this SKU.";
  } else if (grossProfitPerUnitMinor <= 0) {
    breakEvenUnits = null;
    breakEvenNote =
      "Cannot break even: selling price does not exceed variable cost per unit.";
  } else {
    breakEvenUnits = Math.ceil(
      fixedCostAllocationMinor / grossProfitPerUnitMinor
    );
    breakEvenNote = `${breakEvenUnits} units needed to cover allocated fixed costs.`;
  }

  // Recommend price to achieve at least targetMarginPct (e.g. 35%), or +8% optimization if healthy
  const clampedTargetRatio = Math.min(0.85, Math.max(0.05, targetMarginPct / 100));
  const targetPriceMinor = Math.round(
    totalVariableCostPerUnitMinor / (1 - clampedTargetRatio)
  );

  const recommendedPriceMinor =
    grossMarginPct < targetMarginPct
      ? targetPriceMinor
      : Math.round(sellingPriceMinor * 1.05);

  const recommendedGrossProfit =
    recommendedPriceMinor - totalVariableCostPerUnitMinor;
  const recommendedMarginPct = safeMarginPct(
    recommendedGrossProfit,
    recommendedPriceMinor
  );

  const estimatedMonthlyProfitMinor =
    grossProfitPerUnitMinor * estimatedMonthlyUnits - fixedCostAllocationMinor;

  // Conservative 5% demand elasticity adjustment when increasing price
  const priceRatio = recommendedPriceMinor / sellingPriceMinor;
  const projectedUnits =
    priceRatio > 1.15
      ? Math.max(1, Math.round(estimatedMonthlyUnits * 0.92))
      : estimatedMonthlyUnits;
  const recommendedMonthlyProfitMinor =
    recommendedGrossProfit * projectedUnits - fixedCostAllocationMinor;

  const estimatedAdditionalMonthlyProfitMinor =
    recommendedMonthlyProfitMinor - estimatedMonthlyProfitMinor;

  const assumptions = [
    `Variable cost per unit = Unit Cost (${unitCostMinor / 100}) + Additional Variable Cost (${variableCostMinor / 100}).`,
    `Target margin floor set at ${targetMarginPct}%.`,
    priceRatio > 1.15
      ? "Assumes conservative 8% unit volume elasticity on larger (>15%) price increases."
      : "Assumes stable unit volume at minor price adjustments.",
  ];

  return {
    productId: product._id ? String(product._id) : undefined,
    name: product.name,
    sku: product.sku,
    category: product.category,
    hasValidCostData: true,
    sellingPriceMinor,
    totalVariableCostPerUnitMinor,
    grossProfitPerUnitMinor,
    grossMarginPct,
    markupPct,
    breakEvenUnits,
    breakEvenNote,
    recommendedPriceMinor,
    recommendedMarginPct,
    estimatedMonthlyProfitMinor,
    estimatedAdditionalMonthlyProfitMinor,
    targetMarginPct,
    assumptions,
  };
}
