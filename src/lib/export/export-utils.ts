import { jsPDF } from "jspdf";
import { formatMoney } from "@/lib/utils/money";

export function downloadCsv(
  filename: string,
  headers: string[],
  rows: Array<Array<string | number>>
) {
  const escape = (val: string | number) => {
    const str = String(val ?? "");
    if (str.includes(",") || str.includes('"') || str.includes("\n")) {
      return `"${str.replace(/"/g, '""')}"`;
    }
    return str;
  };

  const csvContent = [
    headers.map(escape).join(","),
    ...rows.map((r) => r.map(escape).join(",")),
  ].join("\n");

  const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

export function exportInvoicePdf(invoice: {
  invoiceNumber: string;
  businessName: string;
  customerName: string;
  customerEmail?: string;
  issueDate: string;
  dueDate: string;
  status: string;
  currency: string;
  subtotalMinor: number;
  discountTotalMinor: number;
  taxTotalMinor: number;
  totalMinor: number;
  paidMinor: number;
  outstandingMinor: number;
  notes?: string;
  items: Array<{
    description: string;
    quantity: number;
    unitPriceMinor: number;
    lineTotalMinor: number;
  }>;
}) {
  const doc = new jsPDF();
  doc.setFontSize(18);
  doc.text("INVOICE", 14, 20);
  doc.setFontSize(11);
  doc.text(invoice.businessName, 14, 28);

  doc.setFontSize(10);
  doc.text(`Invoice #: ${invoice.invoiceNumber}`, 140, 20);
  doc.text(`Status: ${invoice.status.toUpperCase()}`, 140, 26);
  doc.text(`Issue Date: ${invoice.issueDate.slice(0, 10)}`, 140, 32);
  doc.text(`Due Date: ${invoice.dueDate.slice(0, 10)}`, 140, 38);

  doc.text("Bill To:", 14, 44);
  doc.text(invoice.customerName, 14, 50);
  if (invoice.customerEmail) {
    doc.text(invoice.customerEmail, 14, 56);
  }

  let y = 70;
  doc.setFont("helvetica", "bold");
  doc.text("Description", 14, y);
  doc.text("Qty", 118, y);
  doc.text("Unit Price", 138, y);
  doc.text("Line Total", 172, y);
  doc.line(14, y + 2, 196, y + 2);
  doc.setFont("helvetica", "normal");

  y += 9;
  for (const item of invoice.items) {
    doc.text(item.description.slice(0, 48), 14, y);
    doc.text(String(item.quantity), 118, y);
    doc.text(formatMoney(item.unitPriceMinor, invoice.currency), 138, y);
    doc.text(formatMoney(item.lineTotalMinor, invoice.currency), 172, y);
    y += 7;
  }

  y += 6;
  doc.line(120, y, 196, y);
  y += 7;
  doc.text(`Subtotal: ${formatMoney(invoice.subtotalMinor, invoice.currency)}`, 132, y);
  y += 6;
  doc.text(`Discount: -${formatMoney(invoice.discountTotalMinor, invoice.currency)}`, 132, y);
  y += 6;
  doc.text(`Tax: ${formatMoney(invoice.taxTotalMinor, invoice.currency)}`, 132, y);
  y += 7;
  doc.setFont("helvetica", "bold");
  doc.text(`Total: ${formatMoney(invoice.totalMinor, invoice.currency)}`, 132, y);
  y += 6;
  doc.setFont("helvetica", "normal");
  doc.text(`Paid: ${formatMoney(invoice.paidMinor, invoice.currency)}`, 132, y);
  y += 6;
  doc.text(
    `Outstanding: ${formatMoney(invoice.outstandingMinor, invoice.currency)}`,
    132,
    y
  );

  if (invoice.notes) {
    y += 14;
    doc.text(`Notes: ${invoice.notes}`, 14, y);
  }

  doc.save(`${invoice.invoiceNumber}.pdf`);
}

export function exportReportPdf(params: {
  title: string;
  businessName: string;
  periodLabel: string;
  lines: Array<{ label: string; value: string }>;
}) {
  const doc = new jsPDF();
  doc.setFontSize(16);
  doc.text(params.title, 14, 20);
  doc.setFontSize(10);
  doc.text(`${params.businessName} | Period: ${params.periodLabel}`, 14, 28);
  doc.text(`Generated: ${new Date().toISOString().slice(0, 10)}`, 14, 34);
  doc.line(14, 38, 196, 38);

  let y = 48;
  for (const row of params.lines) {
    if (y > 275) {
      doc.addPage();
      y = 20;
    }
    doc.setFont("helvetica", "bold");
    doc.text(row.label.slice(0, 65), 14, y);
    doc.setFont("helvetica", "normal");
    doc.text(row.value, 140, y);
    y += 8;
  }

  const slug = params.title.toLowerCase().replace(/[^a-z0-9]+/g, "-");
  doc.save(`${slug}.pdf`);
}
