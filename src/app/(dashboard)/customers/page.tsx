"use client";

import * as React from "react";
import { Archive, Edit2, Eye, Plus, Search, Users } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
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
import { Textarea } from "@/components/ui/textarea";
import { EmptyState, ErrorState, PageLoadingSkeleton } from "@/components/ui/states";
import { apiFetch } from "@/lib/utils/api-client";
import { formatMoney } from "@/lib/utils/money";
import { useToast } from "@/components/ui/toast";

interface CustomerRow {
  id: string;
  name: string;
  email: string;
  phone: string;
  address: string;
  notes: string;
  archived: boolean;
  outstandingBalanceMinor: number;
  overdueBalanceMinor: number;
  overdueInvoicesCount: number;
  invoiceCount: number;
  totalBilledMinor: number;
  totalPaidMinor: number;
}

interface CustomerDetail {
  currency: string;
  customer: CustomerRow;
  invoices: Array<{
    id: string;
    invoiceNumber: string;
    issueDate: string;
    dueDate: string;
    status: string;
    totalMinor: number;
    paidMinor: number;
    outstandingMinor: number;
  }>;
  payments: Array<{
    id: string;
    amountMinor: number;
    paymentDate: string;
    paymentMethod: string;
    referenceNumber: string;
  }>;
}

export default function CustomersPage() {
  const { toast } = useToast();
  const [customers, setCustomers] = React.useState<CustomerRow[]>([]);
  const [currency, setCurrency] = React.useState("INR");
  const [search, setSearch] = React.useState("");
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState("");

  const [formOpen, setFormOpen] = React.useState(false);
  const [editing, setEditing] = React.useState<CustomerRow | null>(null);
  const [saving, setSaving] = React.useState(false);
  const [detail, setDetail] = React.useState<CustomerDetail | null>(null);

  const [cName, setCName] = React.useState("");
  const [cEmail, setCEmail] = React.useState("");
  const [cPhone, setCPhone] = React.useState("");
  const [cAddress, setCAddress] = React.useState("");
  const [cNotes, setCNotes] = React.useState("");

  const loadCustomers = React.useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const qs = search.trim() ? `?search=${encodeURIComponent(search.trim())}` : "";
      const res = await apiFetch<{ currency: string; customers: CustomerRow[] }>(
        `/api/customers${qs}`
      );
      setCurrency(res.currency);
      setCustomers(res.customers);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load customers");
    } finally {
      setLoading(false);
    }
  }, [search]);

  React.useEffect(() => {
    const t = setTimeout(() => {
      void loadCustomers();
    }, 0);
    return () => clearTimeout(t);
  }, [loadCustomers]);

  const openCreate = () => {
    setEditing(null);
    setCName("");
    setCEmail("");
    setCPhone("");
    setCAddress("");
    setCNotes("");
    setFormOpen(true);
  };

  const openEdit = (c: CustomerRow) => {
    setEditing(c);
    setCName(c.name);
    setCEmail(c.email);
    setCPhone(c.phone);
    setCAddress(c.address);
    setCNotes(c.notes);
    setFormOpen(true);
  };

  const openDetails = async (id: string) => {
    try {
      const res = await apiFetch<CustomerDetail>(`/api/customers/${id}`);
      setDetail(res);
    } catch (err) {
      toast({
        title: "Error",
        description: err instanceof Error ? err.message : "Could not load details",
        variant: "error",
      });
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const body = {
        name: cName,
        email: cEmail,
        phone: cPhone,
        address: cAddress,
        notes: cNotes,
      };
      if (editing) {
        await apiFetch(`/api/customers/${editing.id}`, {
          method: "PATCH",
          body: JSON.stringify(body),
        });
        toast({ title: "Customer updated", variant: "success" });
      } else {
        await apiFetch("/api/customers", {
          method: "POST",
          body: JSON.stringify(body),
        });
        toast({ title: "Customer added", variant: "success" });
      }
      setFormOpen(false);
      await loadCustomers();
    } catch (err) {
      toast({
        title: "Save failed",
        description: err instanceof Error ? err.message : "Could not save customer",
        variant: "error",
      });
    } finally {
      setSaving(false);
    }
  };

  const handleArchiveOrDelete = async (id: string) => {
    try {
      const res = await apiFetch<{ archived?: boolean; deleted?: boolean }>(
        `/api/customers/${id}`,
        { method: "DELETE" }
      );
      toast({
        title: res.archived
          ? "Customer archived (linked invoices preserved)"
          : "Customer deleted",
        variant: "success",
      });
      await loadCustomers();
    } catch (err) {
      toast({
        title: "Action failed",
        description: err instanceof Error ? err.message : "Unable to update customer",
        variant: "error",
      });
    }
  };

  const totalOutstanding = customers.reduce(
    (s, c) => s + c.outstandingBalanceMinor,
    0
  );
  const totalOverdue = customers.reduce((s, c) => s + c.overdueBalanceMinor, 0);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h2 className="text-xl font-semibold tracking-tight">
            Customers & Receivables
          </h2>
          <p className="text-sm text-secondary-text">
            Customer outstanding balances are computed dynamically from issued
            invoices and recorded payments.
          </p>
        </div>
        <Button size="sm" onClick={openCreate}>
          <Plus className="h-4 w-4" />
          Add Customer
        </Button>
      </div>

      {/* Summary Strip */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <Card>
          <CardContent className="p-4">
            <p className="text-xs text-secondary-text">Active Customers</p>
            <p className="mt-1 text-2xl font-semibold tabular-nums">
              {customers.length}
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <p className="text-xs text-secondary-text">Total Outstanding Receivables</p>
            <p className="mt-1 text-2xl font-semibold text-primary-text tabular-nums">
              {formatMoney(totalOutstanding, currency)}
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <p className="text-xs text-secondary-text">Overdue Receivables</p>
            <p className="mt-1 text-2xl font-semibold text-danger tabular-nums">
              {formatMoney(totalOverdue, currency)}
            </p>
          </CardContent>
        </Card>
      </div>

      {/* Search */}
      <Card>
        <CardContent className="p-4">
          <div className="relative max-w-md">
            <Search className="pointer-events-none absolute left-2.5 top-2.5 h-4 w-4 text-secondary-text" />
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search customer by name, email, or phone..."
              className="pl-8"
            />
          </div>
        </CardContent>
      </Card>

      {loading ? (
        <PageLoadingSkeleton rows={5} />
      ) : error ? (
        <ErrorState message={error} onRetry={loadCustomers} />
      ) : customers.length === 0 ? (
        <EmptyState
          icon={Users}
          title="No customers found"
          description="Add your first customer to begin issuing invoices and tracking receivables."
          action={
            <Button size="sm" onClick={openCreate}>
              <Plus className="h-4 w-4" />
              Add Customer
            </Button>
          }
        />
      ) : (
        <Card>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-border bg-muted/40 text-left text-xs font-medium text-secondary-text">
                  <th className="px-4 py-3">Customer</th>
                  <th className="px-4 py-3 hidden md:table-cell">Contact</th>
                  <th className="px-4 py-3 text-right">Invoices</th>
                  <th className="px-4 py-3 text-right">Outstanding</th>
                  <th className="px-4 py-3 text-right">Status</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {customers.map((c) => (
                  <tr key={c.id} className="hover:bg-muted/40">
                    <td className="px-4 py-3">
                      <p className="font-medium">{c.name}</p>
                      <p className="text-xs text-secondary-text truncate max-w-[220px]">
                        {c.address || "No address"}
                      </p>
                    </td>
                    <td className="px-4 py-3 text-xs text-secondary-text hidden md:table-cell">
                      <p>{c.email || "—"}</p>
                      <p>{c.phone || ""}</p>
                    </td>
                    <td className="px-4 py-3 text-right tabular-nums text-xs">
                      {c.invoiceCount}
                    </td>
                    <td className="px-4 py-3 text-right font-semibold tabular-nums">
                      {formatMoney(c.outstandingBalanceMinor, currency)}
                    </td>
                    <td className="px-4 py-3 text-right">
                      {c.overdueInvoicesCount > 0 ? (
                        <Badge variant="danger">
                          {c.overdueInvoicesCount} overdue
                        </Badge>
                      ) : c.outstandingBalanceMinor > 0 ? (
                        <Badge variant="warning">Open balance</Badge>
                      ) : (
                        <Badge variant="success">Settled</Badge>
                      )}
                    </td>
                    <td className="px-4 py-3 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1">
                        <Button
                          variant="ghost"
                          size="icon"
                          className="h-8 w-8"
                          onClick={() => openDetails(c.id)}
                          aria-label="Customer details"
                        >
                          <Eye className="h-3.5 w-3.5" />
                        </Button>
                        <Button
                          variant="ghost"
                          size="icon"
                          className="h-8 w-8"
                          onClick={() => openEdit(c)}
                          aria-label="Edit customer"
                        >
                          <Edit2 className="h-3.5 w-3.5" />
                        </Button>
                        <Button
                          variant="ghost"
                          size="icon"
                          className="h-8 w-8 text-danger"
                          onClick={() => handleArchiveOrDelete(c.id)}
                          aria-label="Archive or delete customer"
                        >
                          <Archive className="h-3.5 w-3.5" />
                        </Button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      {/* Create / Edit Modal */}
      <Dialog open={formOpen} onOpenChange={setFormOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{editing ? "Edit Customer" : "Add Customer"}</DialogTitle>
            <DialogDescription>
              Customer billing details for invoicing and receivables tracking.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleSave} className="space-y-3">
            <div className="space-y-1.5">
              <Label>Customer Name</Label>
              <Input required value={cName} onChange={(e) => setCName(e.target.value)} />
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label>Email</Label>
                <Input
                  type="email"
                  value={cEmail}
                  onChange={(e) => setCEmail(e.target.value)}
                />
              </div>
              <div className="space-y-1.5">
                <Label>Phone</Label>
                <Input value={cPhone} onChange={(e) => setCPhone(e.target.value)} />
              </div>
            </div>
            <div className="space-y-1.5">
              <Label>Address</Label>
              <Input value={cAddress} onChange={(e) => setCAddress(e.target.value)} />
            </div>
            <div className="space-y-1.5">
              <Label>Notes</Label>
              <Textarea
                rows={2}
                value={cNotes}
                onChange={(e) => setCNotes(e.target.value)}
              />
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setFormOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" disabled={saving}>
                {saving ? "Saving..." : "Save Customer"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Customer Detail Modal */}
      <Dialog open={Boolean(detail)} onOpenChange={() => setDetail(null)}>
        <DialogContent className="max-w-2xl">
          <DialogHeader>
            <DialogTitle>{detail?.customer.name}</DialogTitle>
            <DialogDescription>
              Outstanding Balance:{" "}
              {detail
                ? formatMoney(detail.customer.outstandingBalanceMinor, detail.currency)
                : ""}
            </DialogDescription>
          </DialogHeader>
          {detail && (
            <div className="space-y-4 text-xs">
              <div>
                <p className="font-semibold mb-2">Invoice History</p>
                {detail.invoices.length === 0 ? (
                  <p className="text-secondary-text">No invoices issued.</p>
                ) : (
                  <div className="space-y-1.5">
                    {detail.invoices.map((inv) => (
                      <div
                        key={inv.id}
                        className="flex items-center justify-between rounded-lg border border-border bg-background px-3 py-2"
                      >
                        <div>
                          <span className="font-semibold">{inv.invoiceNumber}</span>
                          <span className="ml-2 text-secondary-text">
                            Due {inv.dueDate.slice(0, 10)}
                          </span>
                        </div>
                        <div className="flex items-center gap-2">
                          <Badge
                            variant={
                              inv.status === "paid"
                                ? "success"
                                : inv.status === "overdue"
                                ? "danger"
                                : "warning"
                            }
                          >
                            {inv.status.replace("_", " ")}
                          </Badge>
                          <span className="font-semibold tabular-nums">
                            {formatMoney(inv.totalMinor, detail.currency)}
                          </span>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div>
                <p className="font-semibold mb-2">Payment History</p>
                {detail.payments.length === 0 ? (
                  <p className="text-secondary-text">No payments recorded yet.</p>
                ) : (
                  <div className="space-y-1.5">
                    {detail.payments.map((p) => (
                      <div
                        key={p.id}
                        className="flex items-center justify-between rounded-lg border border-border bg-background px-3 py-2"
                      >
                        <span>
                          {p.paymentDate.slice(0, 10)} •{" "}
                          {p.paymentMethod.replace("_", " ")}
                        </span>
                        <span className="font-semibold text-success tabular-nums">
                          +{formatMoney(p.amountMinor, detail.currency)}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
