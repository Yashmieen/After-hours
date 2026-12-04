import mongoose from "mongoose";
import { startOfDay, endOfDay } from "date-fns";
import {
  TransactionModel,
  RecurringTransactionModel,
  CategoryModel,
  CustomerModel,
  ProductModel,
  type IBusiness,
  type IUser,
} from "@/models";
import { transactionCreateSchema } from "@/lib/validations/schemas";
import { ApiHttpError } from "@/lib/auth/context";

export async function queryBusinessTransactions(
  businessId: mongoose.Types.ObjectId,
  searchParams: URLSearchParams,
  forcedType?: "income" | "expense"
) {
  const page = Math.max(1, Number(searchParams.get("page") || 1));
  const limit = Math.min(100, Math.max(1, Number(searchParams.get("limit") || 20)));
  const search = searchParams.get("search")?.trim();
  const type = forcedType || searchParams.get("type")?.trim();
  const category = searchParams.get("category")?.trim();
  const paymentMethod = searchParams.get("paymentMethod")?.trim();
  const startDate = searchParams.get("startDate");
  const endDate = searchParams.get("endDate");
  const sortField = searchParams.get("sortBy") || "date";
  const sortOrder = searchParams.get("sortOrder") === "asc" ? 1 : -1;

  const filter: Record<string, unknown> = { businessId };

  if (type && type !== "all") {
    filter.type = type;
  }
  if (category && category !== "all") {
    filter.category = category;
  }
  if (paymentMethod && paymentMethod !== "all") {
    filter.paymentMethod = paymentMethod;
  }
  if (startDate || endDate) {
    const dateFilter: Record<string, Date> = {};
    if (startDate && !Number.isNaN(Date.parse(startDate))) {
      dateFilter.$gte = startOfDay(new Date(startDate));
    }
    if (endDate && !Number.isNaN(Date.parse(endDate))) {
      dateFilter.$lte = endOfDay(new Date(endDate));
    }
    if (Object.keys(dateFilter).length > 0) {
      filter.date = dateFilter;
    }
  }
  if (search) {
    filter.$or = [
      { description: { $regex: search, $options: "i" } },
      { category: { $regex: search, $options: "i" } },
      { referenceNumber: { $regex: search, $options: "i" } },
      { notes: { $regex: search, $options: "i" } },
    ];
  }

  const allowedSort: Record<string, string> = {
    date: "date",
    amountMinor: "amountMinor",
    category: "category",
    type: "type",
  };
  const sortKey = allowedSort[sortField] || "date";

  const [items, total, categories] = await Promise.all([
    TransactionModel.find(filter)
      .sort({ [sortKey]: sortOrder, createdAt: -1 })
      .skip((page - 1) * limit)
      .limit(limit)
      .lean(),
    TransactionModel.countDocuments(filter),
    CategoryModel.find({ businessId }).sort({ name: 1 }).lean(),
  ]);

  return {
    items: items.map((t) => ({
      id: t._id.toString(),
      type: t.type,
      amountMinor: t.amountMinor,
      currency: t.currency,
      category: t.category,
      description: t.description,
      date: new Date(t.date).toISOString(),
      paymentMethod: t.paymentMethod,
      referenceNumber: t.referenceNumber || "",
      notes: t.notes || "",
      attachmentUrl: t.attachmentUrl || "",
      customerId: t.customerId ? t.customerId.toString() : undefined,
      productId: t.productId ? t.productId.toString() : undefined,
      recurringId: t.recurringId ? t.recurringId.toString() : undefined,
      createdAt: new Date(t.createdAt).toISOString(),
    })),
    pagination: {
      page,
      limit,
      total,
      totalPages: Math.max(1, Math.ceil(total / limit)),
    },
    categories: categories.map((c) => ({
      id: c._id.toString(),
      name: c.name,
      type: c.type,
      color: c.color,
    })),
  };
}

export async function createBusinessTransaction(params: {
  business: IBusiness;
  user: IUser;
  rawBody: unknown;
  forcedType?: "income" | "expense";
}) {
  const { business, user, rawBody, forcedType } = params;
  const payload =
    typeof rawBody === "object" && rawBody !== null && forcedType
      ? { ...(rawBody as Record<string, unknown>), type: forcedType }
      : rawBody;

  const parsed = transactionCreateSchema.safeParse(payload);
  if (!parsed.success) {
    throw new ApiHttpError(
      400,
      "VALIDATION_ERROR",
      parsed.error.issues[0]?.message || "Invalid transaction data",
      parsed.error.flatten()
    );
  }

  const data = parsed.data;
  const txDate = new Date(data.date);

  if (data.customerId) {
    if (
      !mongoose.Types.ObjectId.isValid(data.customerId) ||
      !(await CustomerModel.exists({
        _id: data.customerId,
        businessId: business._id,
      }))
    ) {
      throw new ApiHttpError(
        404,
        "NOT_FOUND",
        "Referenced customer does not belong to this business"
      );
    }
  }

  if (data.productId) {
    if (
      !mongoose.Types.ObjectId.isValid(data.productId) ||
      !(await ProductModel.exists({
        _id: data.productId,
        businessId: business._id,
      }))
    ) {
      throw new ApiHttpError(
        404,
        "NOT_FOUND",
        "Referenced product does not belong to this business"
      );
    }
  }

  let recurringId: mongoose.Types.ObjectId | undefined;
  let recurringOccurrenceKey: string | undefined;

  if (
    data.recurring?.enabled &&
    (data.type === "income" || data.type === "expense")
  ) {
    const nextRun = new Date(txDate);
    if (data.recurring.frequency === "weekly") nextRun.setDate(nextRun.getDate() + 7);
    else if (data.recurring.frequency === "monthly") nextRun.setMonth(nextRun.getMonth() + 1);
    else if (data.recurring.frequency === "quarterly") nextRun.setMonth(nextRun.getMonth() + 3);
    else nextRun.setFullYear(nextRun.getFullYear() + 1);

    const rec = await RecurringTransactionModel.create({
      businessId: business._id,
      createdBy: user._id,
      type: data.type,
      amountMinor: data.amount,
      currency: business.currency,
      category: data.category,
      description: data.description,
      paymentMethod: data.paymentMethod,
      frequency: data.recurring.frequency,
      nextRunDate: startOfDay(nextRun),
      isActive: true,
      lastRunKey: `initial:${txDate.toISOString().slice(0, 10)}`,
    });
    recurringId = rec._id;
    recurringOccurrenceKey = `${rec._id.toString()}:${txDate.toISOString().slice(0, 10)}`;
  }

  const tx = await TransactionModel.create({
    businessId: business._id,
    createdBy: user._id,
    type: data.type,
    amountMinor: data.amount,
    currency: business.currency,
    category: data.category,
    description: data.description,
    date: txDate,
    paymentMethod: data.paymentMethod,
    referenceNumber: data.referenceNumber,
    notes: data.notes,
    attachmentUrl: data.attachmentUrl,
    customerId:
      data.customerId && mongoose.Types.ObjectId.isValid(data.customerId)
        ? new mongoose.Types.ObjectId(data.customerId)
        : undefined,
    productId:
      data.productId && mongoose.Types.ObjectId.isValid(data.productId)
        ? new mongoose.Types.ObjectId(data.productId)
        : undefined,
    recurringId,
    recurringOccurrenceKey,
  });

  // Ensure custom category exists in CategoryModel if user entered a new one
  if (data.type === "income" || data.type === "expense") {
    await CategoryModel.updateOne(
      { businessId: business._id, type: data.type, name: data.category },
      {
        $setOnInsert: {
          businessId: business._id,
          type: data.type,
          name: data.category,
          color: data.type === "income" ? "#21865B" : "#E5AC18",
          isDefault: false,
        },
      },
      { upsert: true }
    );
  }

  return {
    id: tx._id.toString(),
    type: tx.type,
    amountMinor: tx.amountMinor,
    currency: tx.currency,
    category: tx.category,
    description: tx.description,
    date: tx.date.toISOString(),
    paymentMethod: tx.paymentMethod,
    referenceNumber: tx.referenceNumber || "",
    notes: tx.notes || "",
    recurringId: recurringId?.toString(),
  };
}
