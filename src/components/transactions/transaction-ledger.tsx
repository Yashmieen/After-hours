"use client";

import * as React from "react";
import {
  Download,
  Edit2,
  Eye,
  Mic,
  Plus,
  Repeat,
  Search,
  Trash2,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { EmptyState, ErrorState, PageLoadingSkeleton } from "@/components/ui/states";
import { apiFetch } from "@/lib/utils/api-client";
import { downloadCsv } from "@/lib/export/export-utils";
import { formatMoney, minorToMajor } from "@/lib/utils/money";
import { useToast } from "@/components/ui/toast";
import { cn } from "@/lib/utils/cn";
import { VoiceCapturePanel } from "./voice-capture-panel";

export interface LedgerItem {
  id: string;
  type: "income" | "expense" | "transfer" | "refund" | "adjustment";
  amountMinor: number;
  currency: string;
  category: string;
  description: string;
  date: string;
  paymentMethod: "bank_transfer" | "upi" | "card" | "cash" | "cheque" | "other";
  referenceNumber: string;
  notes: string;
  customerId?: string;
  productId?: string;
  recurringId?: string;
}

interface CategoryItem {
  id: string;
  name: string;
  type: "income" | "expense";
  color: string;
}

interface TransactionLedgerProps {
  mode: "all" | "income" | "expense";
  onDataChanged?: () => void;
  customers?: Array<{ id: string; name: string }>;
  products?: Array<{ id: string; name: string }>;
}

const EXPENSE_FALLBACK_CATS = [
  "Rent",
  "Salaries",
  "Marketing",
  "Utilities",
  "Inventory",
  "Transport",
  "Software",
  "Office supplies",
  "Equipment",
  "Taxes",
  "Miscellaneous",
];

const INCOME_FALLBACK_CATS = [
  "Product Sales",
  "Consulting Services",
  "SaaS Subscriptions",
  "Retainers",
  "Support & Maintenance",
];

export function TransactionLedger({
  mode,
  onDataChanged,
  customers = [],
  products = [],
}: TransactionLedgerProps) {
  const { toast } = useToast();
  const [items, setItems] = React.useState<LedgerItem[]>([]);
  const [categories, setCategories] = React.useState<CategoryItem[]>([]);
  const [currency, setCurrency] = React.useState("INR");
  const [page, setPage] = React.useState(1);
  const [totalPages, setTotalPages] = React.useState(1);
  const [totalCount, setTotalCount] = React.useState(0);
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState("");

  // Filters
  const [search, setSearch] = React.useState("");
  const [typeFilter, setTypeFilter] = React.useState<string>(
    mode === "all" ? "all" : mode
  );
  const [categoryFilter, setCategoryFilter] = React.useState("all");
  const [methodFilter, setMethodFilter] = React.useState("all");
  const [startDate, setStartDate] = React.useState("");
  const [endDate, setEndDate] = React.useState("");
  const [sortBy, setSortBy] = React.useState("date");
  const [sortOrder, setSortOrder] = React.useState<"asc" | "desc">("desc");

  // Modal states
  const [formOpen, setFormOpen] = React.useState(false);
  const [entryMode, setEntryMode] = React.useState<"voice" | "manual">("voice");
  const [editingItem, setEditingItem] = React.useState<LedgerItem | null>(null);
  const [detailItem, setDetailItem] = React.useState<LedgerItem | null>(null);
  const [saving, setSaving] = React.useState(false);

  // Form fields
  const [fType, setFType] = React.useState<LedgerItem["type"]>(
    mode === "expense" ? "expense" : "income"
  );
  const [fAmount, setFAmount] = React.useState("");
  const [fCategory, setFCategory] = React.useState(
    mode === "expense" ? "Software" : "Product Sales"
  );
  const [fDescription, setFDescription] = React.useState("");
  const [fDate, setFDate] = React.useState("");
  const [fMethod, setFMethod] =
    React.useState<LedgerItem["paymentMethod"]>("bank_transfer");
  const [fReference, setFReference] = React.useState("");
  const [fNotes, setFNotes] = React.useState("");
  const [fCustomerId, setFCustomerId] = React.useState("");
  const [fProductId, setFProductId] = React.useState("");
  const [fRecurring, setFRecurring] = React.useState(false);
  const [fFrequency, setFFrequency] = React.useState<
    "weekly" | "monthly" | "quarterly" | "yearly"
  >("monthly");

  const endpoint =
    mode === "income"
      ? "/api/income"
      : mode === "expense"
      ? "/api/expenses"
      : "/api/transactions";

  const fetchList = React.useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const qs = new URLSearchParams({
        page: String(page),
        limit: "15",
        sortBy,
        sortOrder,
      });
      if (search.trim()) qs.set("search", search.trim());
      if (mode === "all" && typeFilter !== "all") qs.set("type", typeFilter);
      if (categoryFilter !== "all") qs.set("category", categoryFilter);
      if (methodFilter !== "all") qs.set("paymentMethod", methodFilter);
      if (startDate) qs.set("startDate", startDate);
      if (endDate) qs.set("endDate", endDate);

      const res = await apiFetch<{
        items: LedgerItem[];
        categories: CategoryItem[];
        currency: string;
        pagination: { page: number; total: number; totalPages: number };
      }>(`${endpoint}?${qs.toString()}`);

      setItems(res.items);
      setCategories(res.categories);
      setCurrency(res.currency);
      setTotalPages(res.pagination.totalPages);
      setTotalCount(res.pagination.total);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load transactions");
    } finally {
      setLoading(false);
    }
  }, [
    endpoint,
    page,
    sortBy,
    sortOrder,
    search,
    mode,
    typeFilter,
    categoryFilter,
    methodFilter,
    startDate,
    endDate,
  ]);

  React.useEffect(() => {
    const t = setTimeout(() => {
      void fetchList();
    }, 0);
    return () => clearTimeout(t);
  }, [fetchList]);

  const openCreateModal = React.useCallback(() => {
    setEditingItem(null);
    const defaultType = mode === "expense" ? "expense" : "income";
    setFType(defaultType);
    setFAmount("");
    setFCategory(defaultType === "expense" ? "Software" : "Product Sales");
    setFDescription("");
    setFDate(new Date().toISOString().slice(0, 10));
    setFMethod("bank_transfer");
    setFReference("");
    setFNotes("");
    setFCustomerId("");
    setFProductId("");
    setFRecurring(false);
    setFFrequency("monthly");
    setEntryMode("voice");
    setFormOpen(true);
  }, [mode]);

  React.useEffect(() => {
    if (typeof window === "undefined") return;
    const params = new URLSearchParams(window.location.search);
    if (params.get("new") === "voice") {
      const timer = window.setTimeout(() => {
        openCreateModal();
      }, 0);
      return () => window.clearTimeout(timer);
    }
  }, [openCreateModal]);

  const openEditModal = (item: LedgerItem) => {
    setEditingItem(item);
    setFType(item.type);
    setFAmount(String(minorToMajor(item.amountMinor)));
    setFCategory(item.category);
    setFDescription(item.description);
    setFDate(item.date.slice(0, 10));
    setFMethod(item.paymentMethod);
    setFReference(item.referenceNumber);
    setFNotes(item.notes);
    setFCustomerId(item.customerId || "");
    setFProductId(item.productId || "");
    setFRecurring(false);
    setFormOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    const numeric = Number(fAmount);
    if (!Number.isFinite(numeric) || numeric <= 0) {
      toast({
        title: "Invalid amount",
        description: "Amount must be greater than 0.",
        variant: "error",
      });
      return;
    }

    setSaving(true);
    try {
      if (editingItem) {
        await apiFetch(`/api/transactions/${editingItem.id}`, {
          method: "PATCH",
          body: JSON.stringify({
            type: fType,
            amount: fAmount,
            category: fCategory,
            description: fDescription,
            date: fDate,
            paymentMethod: fMethod,
            referenceNumber: fReference,
            notes: fNotes,
          }),
        });
        toast({ title: "Transaction updated", variant: "success" });
      } else {
        await apiFetch(endpoint, {
          method: "POST",
          body: JSON.stringify({
            type: fType,
            amount: fAmount,
            category: fCategory,
            description: fDescription,
            date: fDate,
            paymentMethod: fMethod,
            referenceNumber: fReference,
            notes: fNotes,
            customerId: fCustomerId || undefined,
            productId: fProductId || undefined,
            recurring:
              fRecurring && (fType === "income" || fType === "expense")
                ? { enabled: true, frequency: fFrequency }
                : undefined,
          }),
        });
        toast({ title: "Transaction recorded", variant: "success" });
      }

      setFormOpen(false);
      await fetchList();
      onDataChanged?.();
    } catch (err) {
      toast({
        title: "Save failed",
        description: err instanceof Error ? err.message : "Could not save transaction",
        variant: "error",
      });
    } finally {
      setSaving(false);
    }
  };

  const handleVoiceConfirmedSave = async (payload: {
    type: LedgerItem["type"];
    amount: string;
    category: string;
    description: string;
    date: string;
    paymentMethod: LedgerItem["paymentMethod"];
    notes: string;
    recurring: {
      enabled: boolean;
      frequency: "weekly" | "monthly" | "quarterly" | "yearly";
    };
  }) => {
    setSaving(true);
    try {
      await apiFetch(endpoint, {
        method: "POST",
        body: JSON.stringify({
          type: payload.type,
          amount: payload.amount,
          category: payload.category,
          description: payload.description,
          date: payload.date,
          paymentMethod: payload.paymentMethod,
          notes: payload.notes,
          recurring:
            payload.recurring.enabled &&
            (payload.type === "income" || payload.type === "expense")
              ? payload.recurring
              : undefined,
        }),
      });
      toast({
        title: "Confirmed & saved to ledger",
        variant: "success",
      });
      setFormOpen(false);
      await fetchList();
      onDataChanged?.();
    } catch (err) {
      toast({
        title: "Save failed",
        description:
          err instanceof Error ? err.message : "Could not save transaction",
        variant: "error",
      });
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (id: string) => {
    try {
      await apiFetch(`/api/transactions/${id}`, { method: "DELETE" });
      toast({ title: "Transaction deleted", variant: "success" });
      await fetchList();
      onDataChanged?.();
    } catch (err) {
      toast({
        title: "Delete failed",
        description: err instanceof Error ? err.message : "Unable to delete",
        variant: "error",
      });
    }
  };

  const handleExportCsv = () => {
    downloadCsv(
      `${mode}-transactions.csv`,
      ["Date", "Type", "Category", "Description", "Payment Method", "Reference", "Amount", "Currency"],
      items.map((i) => [
        i.date.slice(0, 10),
        i.type,
        i.category,
        i.description,
        i.paymentMethod,
        i.referenceNumber,
        minorToMajor(i.amountMinor),
        i.currency,
      ])
    );
  };

  const availableCategoryOptions = React.useMemo(() => {
    const targetType = fType === "income" ? "income" : "expense";
    const dynamic = categories
      .filter((c) => c.type === targetType)
      .map((c) => c.name);
    const fallback =
      targetType === "income" ? INCOME_FALLBACK_CATS : EXPENSE_FALLBACK_CATS;
    return Array.from(new Set([...dynamic, ...fallback]));
  }, [categories, fType]);

  const filterCategoryOptions = React.useMemo(() => {
    const names = categories.map((c) => c.name);
    return Array.from(
      new Set([...names, ...EXPENSE_FALLBACK_CATS, ...INCOME_FALLBACK_CATS])
    );
  }, [categories]);

  return (
    <div className="space-y-4">
      {/* Toolbar */}
      <Card>
        <CardContent className="p-4 space-y-3">
          <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
            <div className="relative flex-1 max-w-md">
              <Search className="pointer-events-none absolute left-2.5 top-2.5 h-4 w-4 text-secondary-text" />
              <Input
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value);
                  setPage(1);
                }}
                placeholder="Search description, category, reference..."
                className="pl-8"
              />
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <Button variant="outline" size="sm" onClick={handleExportCsv}>
                <Download className="h-4 w-4" />
                Export CSV
              </Button>
              <Button size="sm" onClick={openCreateModal}>
                <Plus className="h-4 w-4" />
                {mode === "income"
                  ? "Record Income"
                  : mode === "expense"
                  ? "Record Expense"
                  : "Add Transaction"}
              </Button>
            </div>
          </div>

          {/* Filter Row */}
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-6">
            {mode === "all" && (
              <Select
                value={typeFilter}
                onValueChange={(v) => {
                  setTypeFilter(v);
                  setPage(1);
                }}
              >
                <SelectTrigger>
                  <SelectValue placeholder="Type" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All types</SelectItem>
                  <SelectItem value="income">Income</SelectItem>
                  <SelectItem value="expense">Expense</SelectItem>
                  <SelectItem value="transfer">Transfer</SelectItem>
                  <SelectItem value="refund">Refund</SelectItem>
                  <SelectItem value="adjustment">Adjustment</SelectItem>
                </SelectContent>
              </Select>
            )}

            <Select
              value={categoryFilter}
              onValueChange={(v) => {
                setCategoryFilter(v);
                setPage(1);
              }}
            >
              <SelectTrigger>
                <SelectValue placeholder="Category" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All categories</SelectItem>
                {filterCategoryOptions.map((cat) => (
                  <SelectItem key={cat} value={cat}>
                    {cat}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>

            <Select
              value={methodFilter}
              onValueChange={(v) => {
                setMethodFilter(v);
                setPage(1);
              }}
            >
              <SelectTrigger>
                <SelectValue placeholder="Method" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All methods</SelectItem>
                <SelectItem value="bank_transfer">Bank Transfer</SelectItem>
                <SelectItem value="upi">UPI</SelectItem>
                <SelectItem value="card">Card</SelectItem>
                <SelectItem value="cash">Cash</SelectItem>
                <SelectItem value="cheque">Cheque</SelectItem>
                <SelectItem value="other">Other</SelectItem>
              </SelectContent>
            </Select>

            <Input
              type="date"
              value={startDate}
              onChange={(e) => {
                setStartDate(e.target.value);
                setPage(1);
              }}
              aria-label="Start date"
            />
            <Input
              type="date"
              value={endDate}
              onChange={(e) => {
                setEndDate(e.target.value);
                setPage(1);
              }}
              aria-label="End date"
            />

            <Select
              value={`${sortBy}:${sortOrder}`}
              onValueChange={(v) => {
                const [by, ord] = v.split(":");
                setSortBy(by);
                setSortOrder(ord as "asc" | "desc");
              }}
            >
              <SelectTrigger>
                <SelectValue placeholder="Sort" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="date:desc">Newest first</SelectItem>
                <SelectItem value="date:asc">Oldest first</SelectItem>
                <SelectItem value="amountMinor:desc">Highest amount</SelectItem>
                <SelectItem value="amountMinor:asc">Lowest amount</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </CardContent>
      </Card>

      {/* Table / List */}
      {loading ? (
        <PageLoadingSkeleton rows={6} />
      ) : error ? (
        <ErrorState message={error} onRetry={fetchList} />
      ) : items.length === 0 ? (
        <EmptyState
          title="No matching transactions"
          description="Try clearing your active filters or record a new ledger entry."
          action={
            <Button size="sm" onClick={openCreateModal}>
              <Plus className="h-4 w-4" />
              Add Transaction
            </Button>
          }
        />
      ) : (
        <Card>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-border bg-muted/40 text-left text-xs font-medium text-secondary-text">
                  <th className="px-4 py-3">Date</th>
                  <th className="px-4 py-3">Description</th>
                  <th className="px-4 py-3">Category</th>
                  <th className="px-4 py-3">Type</th>
                  <th className="px-4 py-3 hidden md:table-cell">Method</th>
                  <th className="px-4 py-3 text-right">Amount</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {items.map((item) => (
                  <tr
                    key={item.id}
                    className="hover:bg-muted/40 transition-colors"
                  >
                    <td className="px-4 py-3 text-xs text-secondary-text whitespace-nowrap">
                      {item.date.slice(0, 10)}
                    </td>
                    <td className="px-4 py-3 max-w-[260px]">
                      <div className="flex items-center gap-1.5">
                        <span className="font-medium truncate">
                          {item.description}
                        </span>
                        {item.recurringId && (
                          <Repeat className="h-3.5 w-3.5 text-primary-text shrink-0" />
                        )}
                      </div>
                      {item.referenceNumber && (
                        <p className="text-[11px] text-secondary-text">
                          Ref: {item.referenceNumber}
                        </p>
                      )}
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap">
                      <Badge variant="outline">{item.category}</Badge>
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap">
                      <Badge
                        variant={
                          item.type === "income"
                            ? "success"
                            : item.type === "expense" || item.type === "refund"
                            ? "danger"
                            : "info"
                        }
                        className="capitalize"
                      >
                        {item.type}
                      </Badge>
                    </td>
                    <td className="px-4 py-3 text-xs text-secondary-text capitalize hidden md:table-cell">
                      {item.paymentMethod.replace("_", " ")}
                    </td>
                    <td
                      className={cn(
                        "px-4 py-3 text-right font-semibold tabular-nums whitespace-nowrap",
                        item.type === "income"
                          ? "text-success"
                          : item.type === "expense" || item.type === "refund"
                          ? "text-danger"
                          : "text-foreground"
                      )}
                    >
                      {item.type === "income"
                        ? "+"
                        : item.type === "expense" || item.type === "refund"
                        ? "-"
                        : ""}
                      {formatMoney(item.amountMinor, currency)}
                    </td>
                    <td className="px-4 py-3 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1">
                        <Button
                          variant="ghost"
                          size="icon"
                          className="h-8 w-8"
                          onClick={() => setDetailItem(item)}
                          aria-label="View details"
                        >
                          <Eye className="h-3.5 w-3.5" />
                        </Button>
                        <Button
                          variant="ghost"
                          size="icon"
                          className="h-8 w-8"
                          onClick={() => openEditModal(item)}
                          aria-label="Edit transaction"
                        >
                          <Edit2 className="h-3.5 w-3.5" />
                        </Button>
                        <Button
                          variant="ghost"
                          size="icon"
                          className="h-8 w-8 text-danger hover:text-danger"
                          onClick={() => handleDelete(item.id)}
                          aria-label="Delete transaction"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </Button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Pagination */}
          <div className="flex items-center justify-between border-t border-border px-4 py-3 text-xs text-secondary-text">
            <span>
              Showing {items.length} of {totalCount} records (Page {page} of{" "}
              {totalPages})
            </span>
            <div className="flex items-center gap-2">
              <Button
                variant="outline"
                size="sm"
                disabled={page <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
              >
                Previous
              </Button>
              <Button
                variant="outline"
                size="sm"
                disabled={page >= totalPages}
                onClick={() => setPage((p) => p + 1)}
              >
                Next
              </Button>
            </div>
          </div>
        </Card>
      )}

      {/* Create / Edit Dialog */}
      <Dialog open={formOpen} onOpenChange={setFormOpen}>
        <DialogContent className="max-w-xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>
              {editingItem
                ? "Edit Transaction"
                : entryMode === "voice"
                ? "Add Transaction by Voice"
                : "Record Transaction"}
            </DialogTitle>
            <DialogDescription>
              {editingItem
                ? "All financial metrics and cash balances update deterministically when saved."
                : entryMode === "voice"
                ? "Speak or type naturally — review before saving."
                : "Enter ledger details manually."}
            </DialogDescription>
          </DialogHeader>

          {!editingItem && (
            <div className="grid grid-cols-2 rounded-lg border border-border bg-elevated p-1">
              <button
                type="button"
                onClick={() => setEntryMode("voice")}
                className={cn(
                  "flex items-center justify-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold transition-colors",
                  entryMode === "voice"
                    ? "bg-primary text-primary-foreground shadow-sm"
                    : "text-secondary-text hover:text-foreground"
                )}
              >
                <Mic className="h-3.5 w-3.5" />
                Voice Entry
              </button>
              <button
                type="button"
                onClick={() => setEntryMode("manual")}
                className={cn(
                  "rounded-md px-3 py-1.5 text-xs font-semibold transition-colors",
                  entryMode === "manual"
                    ? "bg-primary text-primary-foreground shadow-sm"
                    : "text-secondary-text hover:text-foreground"
                )}
              >
                Manual Form
              </button>
            </div>
          )}

          {!editingItem && entryMode === "voice" ? (
            <VoiceCapturePanel
              mode={mode}
              currency={currency}
              availableCategoryOptions={availableCategoryOptions}
              onConfirmedSave={handleVoiceConfirmedSave}
              onCancel={() => setFormOpen(false)}
              saving={saving}
            />
          ) : (
          <form onSubmit={handleSave} className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {mode === "all" && (
                <div className="space-y-1.5">
                  <Label>Type</Label>
                  <Select
                    value={fType}
                    onValueChange={(v) => {
                      const nextType = v as LedgerItem["type"];
                      setFType(nextType);
                      setFCategory(
                        nextType === "income" ? "Product Sales" : "Software"
                      );
                    }}
                  >
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="income">Income</SelectItem>
                      <SelectItem value="expense">Expense</SelectItem>
                      <SelectItem value="transfer">Transfer</SelectItem>
                      <SelectItem value="refund">Refund</SelectItem>
                      <SelectItem value="adjustment">Adjustment</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              )}

              <div className="space-y-1.5">
                <Label htmlFor="tx-amount">Amount ({currency})</Label>
                <Input
                  id="tx-amount"
                  type="number"
                  step="0.01"
                  min="0.01"
                  required
                  value={fAmount}
                  onChange={(e) => setFAmount(e.target.value)}
                  placeholder="0.00"
                />
              </div>

              <div className="space-y-1.5">
                <Label>Category</Label>
                <Select value={fCategory} onValueChange={setFCategory}>
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {availableCategoryOptions.map((cat) => (
                      <SelectItem key={cat} value={cat}>
                        {cat}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="tx-date">Date</Label>
                <Input
                  id="tx-date"
                  type="date"
                  required
                  value={fDate}
                  onChange={(e) => setFDate(e.target.value)}
                />
              </div>

              <div className="space-y-1.5">
                <Label>Payment Method</Label>
                <Select
                  value={fMethod}
                  onValueChange={(v) =>
                    setFMethod(v as LedgerItem["paymentMethod"])
                  }
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="bank_transfer">Bank Transfer</SelectItem>
                    <SelectItem value="upi">UPI</SelectItem>
                    <SelectItem value="card">Card</SelectItem>
                    <SelectItem value="cash">Cash</SelectItem>
                    <SelectItem value="cheque">Cheque</SelectItem>
                    <SelectItem value="other">Other</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="tx-ref">Reference Number</Label>
                <Input
                  id="tx-ref"
                  value={fReference}
                  onChange={(e) => setFReference(e.target.value)}
                  placeholder="Optional UTR / Bill #"
                />
              </div>

              {!editingItem && fType === "income" && customers.length > 0 && (
                <div className="space-y-1.5">
                  <Label>Customer (optional)</Label>
                  <Select value={fCustomerId || "none"} onValueChange={(v) => setFCustomerId(v === "none" ? "" : v)}>
                    <SelectTrigger>
                      <SelectValue placeholder="Select customer" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="none">Direct / Unassigned</SelectItem>
                      {customers.map((c) => (
                        <SelectItem key={c.id} value={c.id}>
                          {c.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              )}

              {!editingItem && fType === "income" && products.length > 0 && (
                <div className="space-y-1.5">
                  <Label>Product (optional)</Label>
                  <Select value={fProductId || "none"} onValueChange={(v) => setFProductId(v === "none" ? "" : v)}>
                    <SelectTrigger>
                      <SelectValue placeholder="Select product" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="none">None</SelectItem>
                      {products.map((p) => (
                        <SelectItem key={p.id} value={p.id}>
                          {p.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              )}
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="tx-desc">Description</Label>
              <Input
                id="tx-desc"
                required
                value={fDescription}
                onChange={(e) => setFDescription(e.target.value)}
                placeholder="e.g. AWS monthly cloud hosting"
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="tx-notes">Notes</Label>
              <Textarea
                id="tx-notes"
                value={fNotes}
                onChange={(e) => setFNotes(e.target.value)}
                placeholder="Additional audit context..."
                rows={2}
              />
            </div>

            {!editingItem && (fType === "income" || fType === "expense") && (
              <div className="rounded-lg border border-border bg-background p-3 space-y-2.5">
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-xs font-medium">Recurring Schedule</p>
                    <p className="text-[11px] text-secondary-text">
                      Automatically include future occurrences in Cash Flow Forecast
                    </p>
                  </div>
                  <Switch checked={fRecurring} onCheckedChange={setFRecurring} />
                </div>
                {fRecurring && (
                  <Select
                    value={fFrequency}
                    onValueChange={(v) =>
                      setFFrequency(
                        v as "weekly" | "monthly" | "quarterly" | "yearly"
                      )
                    }
                  >
                    <SelectTrigger className="h-8">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="weekly">Weekly</SelectItem>
                      <SelectItem value="monthly">Monthly</SelectItem>
                      <SelectItem value="quarterly">Quarterly</SelectItem>
                      <SelectItem value="yearly">Yearly</SelectItem>
                    </SelectContent>
                  </Select>
                )}
              </div>
            )}

            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => setFormOpen(false)}
              >
                Cancel
              </Button>
              <Button type="submit" disabled={saving}>
                {saving
                  ? "Saving..."
                  : editingItem
                  ? "Save Changes"
                  : "Record Transaction"}
              </Button>
            </DialogFooter>
          </form>
          )}
        </DialogContent>
      </Dialog>

      {/* Details Dialog */}
      <Dialog open={Boolean(detailItem)} onOpenChange={() => setDetailItem(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Transaction Details</DialogTitle>
          </DialogHeader>
          {detailItem && (
            <div className="space-y-3 text-sm">
              <div className="flex items-center justify-between rounded-lg bg-muted/50 p-3">
                <span className="text-secondary-text">Amount</span>
                <span className="text-lg font-semibold tabular-nums">
                  {formatMoney(detailItem.amountMinor, detailItem.currency)}
                </span>
              </div>
              <div className="grid grid-cols-2 gap-3 text-xs">
                <div>
                  <p className="text-secondary-text">Type</p>
                  <p className="font-medium capitalize">{detailItem.type}</p>
                </div>
                <div>
                  <p className="text-secondary-text">Category</p>
                  <p className="font-medium">{detailItem.category}</p>
                </div>
                <div>
                  <p className="text-secondary-text">Date</p>
                  <p className="font-medium">{detailItem.date.slice(0, 10)}</p>
                </div>
                <div>
                  <p className="text-secondary-text">Payment Method</p>
                  <p className="font-medium capitalize">
                    {detailItem.paymentMethod.replace("_", " ")}
                  </p>
                </div>
              </div>
              <div className="text-xs">
                <p className="text-secondary-text">Description</p>
                <p className="font-medium mt-0.5">{detailItem.description}</p>
              </div>
              {detailItem.referenceNumber && (
                <div className="text-xs">
                  <p className="text-secondary-text">Reference</p>
                  <p className="font-medium mt-0.5">{detailItem.referenceNumber}</p>
                </div>
              )}
              {detailItem.notes && (
                <div className="text-xs">
                  <p className="text-secondary-text">Notes</p>
                  <p className="mt-0.5">{detailItem.notes}</p>
                </div>
              )}
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
