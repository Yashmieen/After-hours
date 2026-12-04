"use client";

import * as React from "react";
import {
  AlertCircle,
  BadgeIndianRupee,
  Calculator,
  Edit2,
  Plus,
  Trash2,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { EmptyState, ErrorState, PageLoadingSkeleton } from "@/components/ui/states";
import { apiFetch } from "@/lib/utils/api-client";
import { formatMoney, minorToMajor } from "@/lib/utils/money";
import { useToast } from "@/components/ui/toast";
import type { PricingMetrics } from "@/services/pricing-recommendation.service";

interface PricingApiResponse {
  currency: string;
  targetMarginPct: number;
  products: PricingMetrics[];
}

export function PricingAdvisorView({ catalogOnly = false }: { catalogOnly?: boolean }) {
  const { toast } = useToast();
  const [data, setData] = React.useState<PricingApiResponse | null>(null);
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState("");
  const [targetMargin, setTargetMargin] = React.useState(35);

  // Price tester state
  const [selectedProductId, setSelectedProductId] = React.useState<string>("");
  const [testPriceInput, setTestPriceInput] = React.useState<string>("");
  const [testResult, setTestResult] = React.useState<PricingMetrics | null>(null);
  const [testing, setTesting] = React.useState(false);

  // Add/Edit Product dialog
  const [modalOpen, setModalOpen] = React.useState(false);
  const [editing, setEditing] = React.useState<PricingMetrics | null>(null);
  const [saving, setSaving] = React.useState(false);

  const [pName, setPName] = React.useState("");
  const [pSku, setPSku] = React.useState("");
  const [pCategory, setPCategory] = React.useState("Product Sales");
  const [pPrice, setPPrice] = React.useState("");
  const [pUnitCost, setPUnitCost] = React.useState("");
  const [pVarCost, setPVarCost] = React.useState("0");
  const [pFixedCost, setPFixedCost] = React.useState("0");
  const [pUnits, setPUnits] = React.useState("10");

  const loadProducts = React.useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const res = await apiFetch<PricingApiResponse>(
        `/api/pricing?targetMargin=${targetMargin}`
      );
      setData(res);
      if (res.products.length > 0 && !selectedProductId) {
        const first = res.products[0];
        setSelectedProductId(first.productId || "");
        setTestPriceInput(
          String(minorToMajor(first.recommendedPriceMinor ?? first.sellingPriceMinor))
        );
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load products");
    } finally {
      setLoading(false);
    }
  }, [targetMargin, selectedProductId]);

  React.useEffect(() => {
    const t = setTimeout(() => {
      void loadProducts();
    }, 0);
    return () => clearTimeout(t);
  }, [loadProducts]);

  const handleTestPrice = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedProductId) return;
    setTesting(true);
    try {
      const res = await apiFetch<{ simulated: PricingMetrics | null }>(
        "/api/pricing/recommend",
        {
          method: "POST",
          body: JSON.stringify({
            productId: selectedProductId,
            targetMarginPct: targetMargin,
            testPrice: testPriceInput,
          }),
        }
      );
      setTestResult(res.simulated);
    } catch (err) {
      toast({
        title: "Simulation failed",
        description: err instanceof Error ? err.message : "Invalid test price",
        variant: "error",
      });
    } finally {
      setTesting(false);
    }
  };

  const openCreate = () => {
    setEditing(null);
    setPName("");
    setPSku("");
    setPCategory("Product Sales");
    setPPrice("");
    setPUnitCost("");
    setPVarCost("0");
    setPFixedCost("0");
    setPUnits("10");
    setModalOpen(true);
  };

  const openEdit = (p: PricingMetrics) => {
    setEditing(p);
    setPName(p.name);
    setPSku(p.sku);
    setPCategory(p.category);
    setPPrice(String(minorToMajor(p.sellingPriceMinor)));
    setPUnitCost(String(minorToMajor(p.totalVariableCostPerUnitMinor)));
    setPVarCost("0");
    setPFixedCost("0");
    setPUnits("10");
    setModalOpen(true);
  };

  const handleSaveProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const body = {
        name: pName,
        sku: pSku,
        category: pCategory,
        sellingPrice: pPrice,
        unitCost: pUnitCost,
        variableCost: pVarCost,
        fixedCostAllocation: pFixedCost,
        estimatedMonthlyUnits: Number(pUnits || 0),
      };
      if (editing?.productId) {
        await apiFetch(`/api/pricing/${editing.productId}`, {
          method: "PATCH",
          body: JSON.stringify(body),
        });
        toast({ title: "Product updated", variant: "success" });
      } else {
        await apiFetch("/api/pricing", {
          method: "POST",
          body: JSON.stringify(body),
        });
        toast({ title: "Product created", variant: "success" });
      }
      setModalOpen(false);
      await loadProducts();
    } catch (err) {
      toast({
        title: "Save failed",
        description: err instanceof Error ? err.message : "Could not save product",
        variant: "error",
      });
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (id?: string) => {
    if (!id) return;
    try {
      await apiFetch(`/api/pricing/${id}`, { method: "DELETE" });
      toast({ title: "Product deleted", variant: "success" });
      await loadProducts();
    } catch (err) {
      toast({
        title: "Delete failed",
        description: err instanceof Error ? err.message : "Unable to delete product",
        variant: "error",
      });
    }
  };

  if (loading && !data) return <PageLoadingSkeleton rows={4} />;
  if (error && !data) return <ErrorState message={error} onRetry={loadProducts} />;
  if (!data) return null;

  const currency = data.currency;
  const selectedProduct = data.products.find(
    (p) => p.productId === selectedProductId
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h2 className="text-xl font-semibold tracking-tight">
            {catalogOnly ? "Products & Unit Economics" : "AI Pricing Advisor"}
          </h2>
          <p className="text-sm text-secondary-text">
            {catalogOnly
              ? "Manage your product catalog, unit costs, variable costs, and break-even thresholds."
              : "Calculate gross margins, markup, break-even units, and test optimal selling prices."}
          </p>
        </div>

        <div className="flex items-center gap-2">
          <div className="flex items-center gap-2 rounded-lg border border-border bg-surface px-3 py-1.5 text-xs">
            <span className="text-secondary-text">Target Margin %</span>
            <Input
              type="number"
              min={5}
              max={85}
              value={targetMargin}
              onChange={(e) => setTargetMargin(Number(e.target.value) || 35)}
              className="h-7 w-16 text-xs"
            />
          </div>
          <Button size="sm" onClick={openCreate}>
            <Plus className="h-4 w-4" />
            Add Product
          </Button>
        </div>
      </div>

      {/* Interactive Price Tester */}
      {!catalogOnly && data.products.length > 0 && (
        <Card className="border-primary/25">
          <CardHeader className="pb-3">
            <CardTitle className="flex items-center gap-2 text-base">
              <Calculator className="h-4 w-4 text-primary-text" />
              Interactive Selling Price Simulator
            </CardTitle>
            <CardDescription>
              Test different selling prices to evaluate margin, markup, and
              break-even volume before updating catalog pricing
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <form
              onSubmit={handleTestPrice}
              className="grid grid-cols-1 sm:grid-cols-4 gap-3 items-end"
            >
              <div className="sm:col-span-2 space-y-1.5">
                <Label>Select Product</Label>
                <select
                  value={selectedProductId}
                  onChange={(e) => {
                    const id = e.target.value;
                    setSelectedProductId(id);
                    const found = data.products.find((p) => p.productId === id);
                    if (found) {
                      setTestPriceInput(
                        String(
                          minorToMajor(
                            found.recommendedPriceMinor ?? found.sellingPriceMinor
                          )
                        )
                      );
                    }
                    setTestResult(null);
                  }}
                  className="flex h-9 w-full rounded-lg border border-border bg-surface px-3 text-sm"
                >
                  {data.products.map((p) => (
                    <option key={p.productId || p.sku} value={p.productId || ""}>
                      {p.name} ({p.sku})
                    </option>
                  ))}
                </select>
              </div>
              <div className="space-y-1.5">
                <Label>Test Price ({currency})</Label>
                <Input
                  type="number"
                  step="0.01"
                  min="0.01"
                  value={testPriceInput}
                  onChange={(e) => setTestPriceInput(e.target.value)}
                />
              </div>
              <Button type="submit" disabled={testing}>
                {testing ? "Calculating..." : "Simulate Price"}
              </Button>
            </form>

            {selectedProduct && (
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 rounded-xl border border-border bg-background p-4 text-xs">
                <div>
                  <p className="text-secondary-text">Current Price</p>
                  <p className="mt-1 text-base font-semibold tabular-nums">
                    {formatMoney(selectedProduct.sellingPriceMinor, currency)}
                  </p>
                  <p className="text-[11px] text-secondary-text">
                    Margin: {selectedProduct.grossMarginPct}%
                  </p>
                </div>
                <div>
                  <p className="text-secondary-text">Suggested Price</p>
                  <p className="mt-1 text-base font-semibold text-primary-text tabular-nums">
                    {selectedProduct.recommendedPriceMinor
                      ? formatMoney(selectedProduct.recommendedPriceMinor, currency)
                      : "N/A"}
                  </p>
                  <p className="text-[11px] text-secondary-text">
                    Expected: {selectedProduct.recommendedMarginPct ?? 0}%
                  </p>
                </div>
                <div>
                  <p className="text-secondary-text">Tested Price</p>
                  <p className="mt-1 text-base font-semibold text-info tabular-nums">
                    {testResult
                      ? formatMoney(testResult.sellingPriceMinor, currency)
                      : "—"}
                  </p>
                  <p className="text-[11px] text-secondary-text">
                    {testResult
                      ? `Margin: ${testResult.grossMarginPct}% | Markup: ${testResult.markupPct}%`
                      : "Run simulation"}
                  </p>
                </div>
                <div>
                  <p className="text-secondary-text">Est. Profit Delta</p>
                  <p className="mt-1 text-base font-semibold text-success tabular-nums">
                    {testResult
                      ? formatMoney(
                          testResult.estimatedMonthlyProfitMinor -
                            selectedProduct.estimatedMonthlyProfitMinor,
                          currency
                        )
                      : selectedProduct.estimatedAdditionalMonthlyProfitMinor !== null
                      ? `+${formatMoney(
                          selectedProduct.estimatedAdditionalMonthlyProfitMinor,
                          currency
                        )}`
                      : "—"}
                  </p>
                  <p className="text-[11px] text-secondary-text">Monthly impact</p>
                </div>
              </div>
            )}
          </CardContent>
        </Card>
      )}

      {/* Product Cards */}
      {data.products.length === 0 ? (
        <EmptyState
          icon={BadgeIndianRupee}
          title="No products added yet"
          description="Add your products or service packages with unit costs to compute margins and pricing recommendations."
          action={
            <Button size="sm" onClick={openCreate}>
              <Plus className="h-4 w-4" />
              Add First Product
            </Button>
          }
        />
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {data.products.map((p) => (
            <Card key={p.productId || p.sku}>
              <CardHeader className="pb-3 flex flex-row items-start justify-between gap-2">
                <div>
                  <div className="flex items-center gap-2">
                    <CardTitle className="text-base">{p.name}</CardTitle>
                    <Badge variant="outline" className="text-[10px]">
                      {p.sku}
                    </Badge>
                  </div>
                  <CardDescription>{p.category}</CardDescription>
                </div>
                <div className="flex items-center gap-1">
                  <Button
                    variant="ghost"
                    size="icon"
                    className="h-8 w-8"
                    onClick={() => openEdit(p)}
                    aria-label="Edit product"
                  >
                    <Edit2 className="h-3.5 w-3.5" />
                  </Button>
                  <Button
                    variant="ghost"
                    size="icon"
                    className="h-8 w-8 text-danger"
                    onClick={() => handleDelete(p.productId)}
                    aria-label="Delete product"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </Button>
                </div>
              </CardHeader>

              <CardContent className="space-y-3 text-xs">
                {!p.hasValidCostData ? (
                  <div className="flex items-start gap-2 rounded-lg border border-warning/40 bg-warning-soft p-3 text-foreground">
                    <AlertCircle className="h-4 w-4 text-warning shrink-0 mt-0.5" />
                    <span>{p.missingDataReason}</span>
                  </div>
                ) : (
                  <>
                    <div className="grid grid-cols-3 gap-2 rounded-lg bg-muted/40 p-3">
                      <div>
                        <p className="text-secondary-text">Selling Price</p>
                        <p className="font-semibold text-sm tabular-nums">
                          {formatMoney(p.sellingPriceMinor, currency)}
                        </p>
                      </div>
                      <div>
                        <p className="text-secondary-text">Unit Var. Cost</p>
                        <p className="font-semibold text-sm tabular-nums">
                          {formatMoney(p.totalVariableCostPerUnitMinor, currency)}
                        </p>
                      </div>
                      <div>
                        <p className="text-secondary-text">Gross Profit / Unit</p>
                        <p className="font-semibold text-sm text-success tabular-nums">
                          {formatMoney(p.grossProfitPerUnitMinor, currency)}
                        </p>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <Badge
                          variant={
                            p.grossMarginPct >= targetMargin
                              ? "success"
                              : p.grossMarginPct >= 20
                              ? "warning"
                              : "danger"
                          }
                        >
                          Margin: {p.grossMarginPct}%
                        </Badge>
                        <Badge variant="secondary">Markup: {p.markupPct}%</Badge>
                      </div>
                      <span className="text-secondary-text">
                        Break-even:{" "}
                        <strong className="text-foreground">
                          {p.breakEvenUnits !== null ? `${p.breakEvenUnits} units` : "N/A"}
                        </strong>
                      </span>
                    </div>

                    {p.recommendedPriceMinor !== null && (
                      <div className="rounded-lg border border-border bg-background p-3 space-y-1">
                        <div className="flex items-center justify-between">
                          <span className="font-semibold text-primary-text">
                            Recommended Price:{" "}
                            {formatMoney(p.recommendedPriceMinor, currency)}
                          </span>
                          <span className="text-success font-medium">
                            {p.recommendedMarginPct}% expected margin
                          </span>
                        </div>
                        <p className="text-[11px] text-secondary-text">
                          {p.assumptions[0]} {p.assumptions[2]}
                        </p>
                      </div>
                    )}
                  </>
                )}
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      {/* Product Modal */}
      <Dialog open={modalOpen} onOpenChange={setModalOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{editing ? "Edit Product" : "Add Product / SKU"}</DialogTitle>
            <DialogDescription>
              Provide selling price and cost structure for accurate margin and
              break-even math.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleSaveProduct} className="space-y-3">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1.5 sm:col-span-2">
                <Label>Product Name</Label>
                <Input required value={pName} onChange={(e) => setPName(e.target.value)} />
              </div>
              <div className="space-y-1.5">
                <Label>SKU</Label>
                <Input required value={pSku} onChange={(e) => setPSku(e.target.value)} />
              </div>
              <div className="space-y-1.5">
                <Label>Category</Label>
                <Input required value={pCategory} onChange={(e) => setPCategory(e.target.value)} />
              </div>
              <div className="space-y-1.5">
                <Label>Selling Price ({currency})</Label>
                <Input
                  type="number"
                  step="0.01"
                  min="0.01"
                  required
                  value={pPrice}
                  onChange={(e) => setPPrice(e.target.value)}
                />
              </div>
              <div className="space-y-1.5">
                <Label>Unit Cost ({currency})</Label>
                <Input
                  type="number"
                  step="0.01"
                  min="0"
                  required
                  value={pUnitCost}
                  onChange={(e) => setPUnitCost(e.target.value)}
                />
              </div>
              <div className="space-y-1.5">
                <Label>Additional Variable Cost ({currency})</Label>
                <Input
                  type="number"
                  step="0.01"
                  min="0"
                  value={pVarCost}
                  onChange={(e) => setPVarCost(e.target.value)}
                />
              </div>
              <div className="space-y-1.5">
                <Label>Allocated Fixed Cost ({currency})</Label>
                <Input
                  type="number"
                  step="0.01"
                  min="0"
                  value={pFixedCost}
                  onChange={(e) => setPFixedCost(e.target.value)}
                />
              </div>
              <div className="space-y-1.5">
                <Label>Estimated Monthly Units</Label>
                <Input
                  type="number"
                  min="0"
                  value={pUnits}
                  onChange={(e) => setPUnits(e.target.value)}
                />
              </div>
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setModalOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" disabled={saving}>
                {saving ? "Saving..." : "Save Product"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
