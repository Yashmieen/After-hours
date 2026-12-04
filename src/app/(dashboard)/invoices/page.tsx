"use client";

import * as React from "react";
import { Ban, CreditCard, Download, Eye, FileText, Plus, Send, Trash2 } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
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
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { EmptyState, ErrorState, PageLoadingSkeleton } from "@/components/ui/states";
import { apiFetch } from "@/lib/utils/api-client";
import { exportInvoicePdf } from "@/lib/export/export-utils";
import { formatMoney, minorToMajor } from "@/lib/utils/money";
import { useToast } from "@/components/ui/toast";
import { useAppSession } from "@/hooks/use-session";

interface InvoiceRow {
  id: string;
  invoiceNumber: string;
  customerId: string;
  customerName: string;
  customerEmail: string;
  issueDate: string;
  dueDate: string;
  status: "draft" | "sent" | "partially_paid" | "paid" | "overdue" | "cancelled";
  currency: string;
  subtotalMinor: number;
  discountTotalMinor: number;
  taxTotalMinor: number;
  totalMinor: number;
  paidMinor: number;
  outstandingMinor: number;
  notes: string;
  items: Array<{
    description: string;
    quantity: number;
    unitPriceMinor: number;
    discountMinor: number;
    taxRateBps: number;
    lineTotalMinor: number;
  }>;
}

export default function InvoicesPage() {
  const { business } = useAppSession();
  const { toast } = useToast();
  const [invoices, setInvoices] = React.useState<InvoiceRow[]>([]);
  const [customers, setCustomers] = React.useState<Array<{ id: string; name: string }>>([]);
  const [products, setProducts] = React.useState<
    Array<{ id: string; name: string; sellingPriceMinor: number }>
  >([]);
  const [currency, setCurrency] = React.useState("INR");
  const [statusFilter, setStatusFilter] = React.useState("all");
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState("");

  // Create invoice dialog
  const [createOpen, setCreateOpen] = React.useState(false);
  const [saving, setSaving] = React.useState(false);
  const [customerId, setCustomerId] = React.useState("");
  const [issueDate, setIssueDate] = React.useState("");
  const [dueDate, setDueDate] = React.useState("");
  const [invStatus, setInvStatus] = React.useState<"draft" | "sent">("sent");
  const [invNotes, setInvNotes] = React.useState("");
  const [lineItems, setLineItems] = React.useState([
    { description: "", quantity: 1, unitPrice: "", discount: "0", taxRatePct: 18 },
  ]);

  // Payment dialog
  const [payInvoice, setPayInvoice] = React.useState<InvoiceRow | null>(null);
  const [payAmount, setPayAmount] = React.useState("");
  const [payDate, setPayDate] = React.useState("");
  const [payMethod, setPayMethod] = React.useState<
    "bank_transfer" | "upi" | "card" | "cash" | "cheque" | "other"
  >("bank_transfer");
  const [payRef, setPayRef] = React.useState("");

  // Detail dialog
  const [detailInvoice, setDetailInvoice] = React.useState<InvoiceRow | null>(null);

  const loadInvoices = React.useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const res = await apiFetch<{
        currency: string;
        invoices: InvoiceRow[];
        customers: Array<{ id: string; name: string }>;
        products: Array<{ id: string; name: string; sellingPriceMinor: number }>;
      }>(`/api/invoices?status=${statusFilter}`);
      setCurrency(res.currency);
      setInvoices(res.invoices);
      setCustomers(res.customers);
      setProducts(res.products);
      if (res.customers.length > 0 && !customerId) {
        setCustomerId(res.customers[0].id);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load invoices");
    } finally {
      setLoading(false);
    }
  }, [statusFilter, customerId]);

  React.useEffect(() => {
    const t = setTimeout(() => {
      void loadInvoices();
    }, 0);
    return () => clearTimeout(t);
  }, [loadInvoices]);

  const handleCreateInvoice = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await apiFetch("/api/invoices", {
        method: "POST",
        body: JSON.stringify({
          customerId,
          issueDate,
          dueDate,
          status: invStatus,
          notes: invNotes,
          items: lineItems,
        }),
      });
      toast({ title: "Invoice created", variant: "success" });
      setCreateOpen(false);
      setLineItems([
        { description: "", quantity: 1, unitPrice: "", discount: "0", taxRatePct: 18 },
      ]);
      await loadInvoices();
    } catch (err) {
      toast({
        title: "Create failed",
        description: err instanceof Error ? err.message : "Could not create invoice",
        variant: "error",
      });
    } finally {
      setSaving(false);
    }
  };

  const handleRecordPayment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!payInvoice) return;
    setSaving(true);
    try {
      await apiFetch(`/api/invoices/${payInvoice.id}/payments`, {
        method: "POST",
        body: JSON.stringify({
          amount: payAmount,
          paymentDate: payDate,
          paymentMethod: payMethod,
          referenceNumber: payRef,
        }),
      });
      toast({
        title: "Payment recorded",
        description: "Invoice status and cash ledger updated.",
        variant: "success",
      });
      setPayInvoice(null);
      await loadInvoices();
    } catch (err) {
      toast({
        title: "Payment failed",
        description: err instanceof Error ? err.message : "Invalid payment amount",
        variant: "error",
      });
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteInvoice = async (id: string) => {
    try {
      await apiFetch(`/api/invoices/${id}`, { method: "DELETE" });
      toast({ title: "Invoice deleted", variant: "success" });
      await loadInvoices();
    } catch (err) {
      toast({
        title: "Cannot delete invoice",
        description: err instanceof Error ? err.message : "Error deleting invoice",
        variant: "error",
      });
    }
  };

  const handleUpdateInvoiceStatus = async (
    id: string,
    status: "sent" | "cancelled"
  ) => {
    try {
      await apiFetch(`/api/invoices/${id}`, {
        method: "PATCH",
        body: JSON.stringify({ status }),
      });
      toast({
        title: status === "sent" ? "Invoice marked as Sent" : "Invoice cancelled",
        variant: "success",
      });
      await loadInvoices();
    } catch (err) {
      toast({
        title: "Status update failed",
        description: err instanceof Error ? err.message : "Could not update invoice",
        variant: "error",
      });
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h2 className="text-xl font-semibold tracking-tight">
            Invoices & Receivables Billing
          </h2>
          <p className="text-sm text-secondary-text">
            Issue itemized invoices, record partial or full payments, and export
            PDFs.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <Select value={statusFilter} onValueChange={setStatusFilter}>
            <SelectTrigger className="w-40">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All statuses</SelectItem>
              <SelectItem value="draft">Draft</SelectItem>
              <SelectItem value="sent">Sent</SelectItem>
              <SelectItem value="partially_paid">Partially paid</SelectItem>
              <SelectItem value="paid">Paid</SelectItem>
              <SelectItem value="overdue">Overdue</SelectItem>
              <SelectItem value="cancelled">Cancelled</SelectItem>
            </SelectContent>
          </Select>

          <Button
            size="sm"
            onClick={() => {
              const today = new Date();
              const due = new Date(today);
              due.setDate(due.getDate() + 15);
              setIssueDate(today.toISOString().slice(0, 10));
              setDueDate(due.toISOString().slice(0, 10));
              setCreateOpen(true);
            }}
            disabled={customers.length === 0}
          >
            <Plus className="h-4 w-4" />
            Create Invoice
          </Button>
        </div>
      </div>

      {loading ? (
        <PageLoadingSkeleton rows={5} />
      ) : error ? (
        <ErrorState message={error} onRetry={loadInvoices} />
      ) : invoices.length === 0 ? (
        <EmptyState
          icon={FileText}
          title="No invoices found"
          description={
            customers.length === 0
              ? "Add a customer first, then issue your first invoice."
              : "Create an invoice to bill customers and track receivables."
          }
        />
      ) : (
        <Card>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-border bg-muted/40 text-left text-xs font-medium text-secondary-text">
                  <th className="px-4 py-3">Invoice #</th>
                  <th className="px-4 py-3">Customer</th>
                  <th className="px-4 py-3 hidden md:table-cell">Due Date</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3 text-right">Total</th>
                  <th className="px-4 py-3 text-right">Outstanding</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {invoices.map((inv) => (
                  <tr key={inv.id} className="hover:bg-muted/40">
                    <td className="px-4 py-3 font-semibold">{inv.invoiceNumber}</td>
                    <td className="px-4 py-3">{inv.customerName}</td>
                    <td className="px-4 py-3 text-xs text-secondary-text hidden md:table-cell">
                      {inv.dueDate.slice(0, 10)}
                    </td>
                    <td className="px-4 py-3">
                      <Badge
                        variant={
                          inv.status === "paid"
                            ? "success"
                            : inv.status === "overdue"
                            ? "danger"
                            : inv.status === "partially_paid"
                            ? "info"
                            : inv.status === "cancelled"
                            ? "secondary"
                            : "warning"
                        }
                        className="capitalize"
                      >
                        {inv.status.replace("_", " ")}
                      </Badge>
                    </td>
                    <td className="px-4 py-3 text-right tabular-nums">
                      {formatMoney(inv.totalMinor, currency)}
                    </td>
                    <td className="px-4 py-3 text-right font-semibold tabular-nums">
                      {formatMoney(inv.outstandingMinor, currency)}
                    </td>
                    <td className="px-4 py-3 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1">
                        {inv.status === "draft" && (
                          <Button
                            size="sm"
                            variant="outline"
                            className="h-7 px-2 text-xs"
                            onClick={() => handleUpdateInvoiceStatus(inv.id, "sent")}
                          >
                            <Send className="h-3.5 w-3.5" />
                            Send
                          </Button>
                        )}
                        {inv.outstandingMinor > 0 &&
                          inv.status !== "cancelled" &&
                          inv.status !== "draft" && (
                            <Button
                              size="sm"
                              variant="outline"
                              className="h-7 px-2 text-xs"
                              onClick={() => {
                                setPayInvoice(inv);
                                setPayDate(new Date().toISOString().slice(0, 10));
                                setPayAmount(String(minorToMajor(inv.outstandingMinor)));
                              }}
                            >
                              <CreditCard className="h-3.5 w-3.5" />
                              Pay
                            </Button>
                          )}
                        {inv.paidMinor === 0 && inv.status !== "cancelled" && (
                          <Button
                            variant="ghost"
                            size="icon"
                            className="h-8 w-8 text-warning"
                            onClick={() => handleUpdateInvoiceStatus(inv.id, "cancelled")}
                            aria-label="Cancel invoice"
                          >
                            <Ban className="h-3.5 w-3.5" />
                          </Button>
                        )}
                        <Button
                          variant="ghost"
                          size="icon"
                          className="h-8 w-8"
                          onClick={() => setDetailInvoice(inv)}
                          aria-label="View invoice"
                        >
                          <Eye className="h-3.5 w-3.5" />
                        </Button>
                        <Button
                          variant="ghost"
                          size="icon"
                          className="h-8 w-8"
                          onClick={() =>
                            exportInvoicePdf({
                              ...inv,
                              businessName: business?.name || "Personal AI CFO",
                            })
                          }
                          aria-label="Download PDF"
                        >
                          <Download className="h-3.5 w-3.5" />
                        </Button>
                        {inv.paidMinor === 0 && (
                          <Button
                            variant="ghost"
                            size="icon"
                            className="h-8 w-8 text-danger"
                            onClick={() => handleDeleteInvoice(inv.id)}
                            aria-label="Delete invoice"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </Button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      {/* Create Invoice Modal */}
      <Dialog open={createOpen} onOpenChange={setCreateOpen}>
        <DialogContent className="max-w-2xl">
          <DialogHeader>
            <DialogTitle>Create New Invoice</DialogTitle>
            <DialogDescription>
              Line totals, discounts, and taxes are calculated deterministically.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleCreateInvoice} className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label>Customer</Label>
                <select
                  value={customerId}
                  onChange={(e) => setCustomerId(e.target.value)}
                  className="flex h-9 w-full rounded-lg border border-border bg-surface px-3 text-sm"
                  required
                >
                  {customers.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </div>
              <div className="space-y-1.5">
                <Label>Status</Label>
                <select
                  value={invStatus}
                  onChange={(e) => setInvStatus(e.target.value as "draft" | "sent")}
                  className="flex h-9 w-full rounded-lg border border-border bg-surface px-3 text-sm"
                >
                  <option value="sent">Sent</option>
                  <option value="draft">Draft</option>
                </select>
              </div>
              <div className="space-y-1.5">
                <Label>Issue Date</Label>
                <Input
                  type="date"
                  value={issueDate}
                  onChange={(e) => setIssueDate(e.target.value)}
                  required
                />
              </div>
              <div className="space-y-1.5">
                <Label>Due Date</Label>
                <Input
                  type="date"
                  value={dueDate}
                  onChange={(e) => setDueDate(e.target.value)}
                  required
                />
              </div>
            </div>

            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <Label>Line Items</Label>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() =>
                    setLineItems((prev) => [
                      ...prev,
                      {
                        description: "",
                        quantity: 1,
                        unitPrice: "",
                        discount: "0",
                        taxRatePct: 18,
                      },
                    ])
                  }
                >
                  + Add Line
                </Button>
              </div>
              {lineItems.map((item, idx) => (
                <div
                  key={idx}
                  className="grid grid-cols-12 gap-2 rounded-lg border border-border bg-background p-2.5"
                >
                  <div className="col-span-12 sm:col-span-5 space-y-1">
                    <Input
                      placeholder="Item description"
                      required
                      value={item.description}
                      onChange={(e) => {
                        const next = [...lineItems];
                        next[idx].description = e.target.value;
                        setLineItems(next);
                      }}
                    />
                    {products.length > 0 && (
                      <select
                        onChange={(e) => {
                          const p = products.find((x) => x.id === e.target.value);
                          if (!p) return;
                          const next = [...lineItems];
                          next[idx].description = p.name;
                          next[idx].unitPrice = String(minorToMajor(p.sellingPriceMinor));
                          setLineItems(next);
                        }}
                        className="w-full rounded border border-border bg-surface px-2 py-1 text-[11px] text-secondary-text"
                        defaultValue=""
                      >
                        <option value="" disabled>
                          Quick-fill from product...
                        </option>
                        {products.map((p) => (
                          <option key={p.id} value={p.id}>
                            {p.name}
                          </option>
                        ))}
                      </select>
                    )}
                  </div>
                  <div className="col-span-4 sm:col-span-2">
                    <Input
                      type="number"
                      min="0.01"
                      step="0.01"
                      placeholder="Qty"
                      required
                      value={item.quantity}
                      onChange={(e) => {
                        const next = [...lineItems];
                        next[idx].quantity = Number(e.target.value) || 1;
                        setLineItems(next);
                      }}
                    />
                  </div>
                  <div className="col-span-4 sm:col-span-3">
                    <Input
                      type="number"
                      min="0"
                      step="0.01"
                      placeholder={`Price (${currency})`}
                      required
                      value={item.unitPrice}
                      onChange={(e) => {
                        const next = [...lineItems];
                        next[idx].unitPrice = e.target.value;
                        setLineItems(next);
                      }}
                    />
                  </div>
                  <div className="col-span-4 sm:col-span-2">
                    <Input
                      type="number"
                      min="0"
                      max="100"
                      placeholder="Tax %"
                      value={item.taxRatePct}
                      onChange={(e) => {
                        const next = [...lineItems];
                        next[idx].taxRatePct = Number(e.target.value) || 0;
                        setLineItems(next);
                      }}
                    />
                  </div>
                </div>
              ))}
            </div>

            <div className="space-y-1.5">
              <Label>Notes</Label>
              <Input
                value={invNotes}
                onChange={(e) => setInvNotes(e.target.value)}
                placeholder="Payment terms or PO reference..."
              />
            </div>

            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setCreateOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" disabled={saving}>
                {saving ? "Creating..." : "Create Invoice"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Record Payment Modal */}
      <Dialog open={Boolean(payInvoice)} onOpenChange={() => setPayInvoice(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Record Invoice Payment</DialogTitle>
            <DialogDescription>
              {payInvoice?.invoiceNumber} — Outstanding:{" "}
              {payInvoice
                ? formatMoney(payInvoice.outstandingMinor, currency)
                : ""}
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleRecordPayment} className="space-y-3">
            <div className="space-y-1.5">
              <Label>Payment Amount ({currency})</Label>
              <Input
                type="number"
                step="0.01"
                min="0.01"
                required
                value={payAmount}
                onChange={(e) => setPayAmount(e.target.value)}
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label>Payment Date</Label>
                <Input
                  type="date"
                  required
                  value={payDate}
                  onChange={(e) => setPayDate(e.target.value)}
                />
              </div>
              <div className="space-y-1.5">
                <Label>Method</Label>
                <select
                  value={payMethod}
                  onChange={(e) =>
                    setPayMethod(e.target.value as typeof payMethod)
                  }
                  className="flex h-9 w-full rounded-lg border border-border bg-surface px-3 text-sm"
                >
                  <option value="bank_transfer">Bank Transfer</option>
                  <option value="upi">UPI</option>
                  <option value="card">Card</option>
                  <option value="cash">Cash</option>
                  <option value="cheque">Cheque</option>
                </select>
              </div>
            </div>
            <div className="space-y-1.5">
              <Label>Reference #</Label>
              <Input
                value={payRef}
                onChange={(e) => setPayRef(e.target.value)}
                placeholder="UTR / Transaction ref"
              />
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setPayInvoice(null)}>
                Cancel
              </Button>
              <Button type="submit" disabled={saving}>
                {saving ? "Recording..." : "Record Payment"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Invoice Details Modal */}
      <Dialog open={Boolean(detailInvoice)} onOpenChange={() => setDetailInvoice(null)}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>{detailInvoice?.invoiceNumber}</DialogTitle>
            <DialogDescription>
              Customer: {detailInvoice?.customerName}
            </DialogDescription>
          </DialogHeader>
          {detailInvoice && (
            <div className="space-y-3 text-xs">
              <div className="space-y-1.5">
                {detailInvoice.items.map((it, idx) => (
                  <div
                    key={idx}
                    className="flex justify-between rounded-lg border border-border bg-background p-2.5"
                  >
                    <div>
                      <p className="font-medium">{it.description}</p>
                      <p className="text-secondary-text">
                        Qty {it.quantity} ×{" "}
                        {formatMoney(it.unitPriceMinor, currency)}
                      </p>
                    </div>
                    <span className="font-semibold tabular-nums">
                      {formatMoney(it.lineTotalMinor, currency)}
                    </span>
                  </div>
                ))}
              </div>
              <div className="rounded-lg bg-muted/40 p-3 space-y-1">
                <div className="flex justify-between">
                  <span>Total</span>
                  <span className="font-semibold tabular-nums">
                    {formatMoney(detailInvoice.totalMinor, currency)}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span>Paid</span>
                  <span className="text-success font-semibold tabular-nums">
                    {formatMoney(detailInvoice.paidMinor, currency)}
                  </span>
                </div>
                <div className="flex justify-between border-t border-border pt-1">
                  <span>Outstanding</span>
                  <span className="text-danger font-bold tabular-nums">
                    {formatMoney(detailInvoice.outstandingMinor, currency)}
                  </span>
                </div>
              </div>
              <Button
                variant="outline"
                size="sm"
                className="w-full"
                onClick={() =>
                  exportInvoicePdf({
                    ...detailInvoice,
                    businessName: business?.name || "Personal AI CFO",
                  })
                }
              >
                <Download className="h-4 w-4" />
                Export PDF Invoice
              </Button>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
