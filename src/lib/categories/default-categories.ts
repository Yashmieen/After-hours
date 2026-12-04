import mongoose from "mongoose";
import { CategoryModel } from "@/models";

export const DEFAULT_EXPENSE_CATEGORIES = [
  { name: "Rent", color: "#E5AC18" },
  { name: "Salaries", color: "#4D6B8A" },
  { name: "Marketing", color: "#D99A13" },
  { name: "Utilities", color: "#21865B" },
  { name: "Inventory", color: "#D94B4B" },
  { name: "Transport", color: "#77756D" },
  { name: "Software", color: "#5C7A99" },
  { name: "Office supplies", color: "#B58900" },
  { name: "Equipment", color: "#4F5D75" },
  { name: "Taxes", color: "#C9930D" },
  { name: "Miscellaneous", color: "#8C897F" },
];

export const DEFAULT_INCOME_CATEGORIES = [
  { name: "Product Sales", color: "#21865B" },
  { name: "Consulting Services", color: "#E5AC18" },
  { name: "SaaS Subscriptions", color: "#4D6B8A" },
  { name: "Retainers", color: "#368F6E" },
  { name: "Support & Maintenance", color: "#C9930D" },
];

export async function seedDefaultCategories(
  businessId: mongoose.Types.ObjectId
) {
  const ops = [
    ...DEFAULT_EXPENSE_CATEGORIES.map((c) => ({
      updateOne: {
        filter: { businessId, type: "expense" as const, name: c.name },
        update: {
          $setOnInsert: {
            businessId,
            type: "expense" as const,
            name: c.name,
            color: c.color,
            isDefault: true,
          },
        },
        upsert: true,
      },
    })),
    ...DEFAULT_INCOME_CATEGORIES.map((c) => ({
      updateOne: {
        filter: { businessId, type: "income" as const, name: c.name },
        update: {
          $setOnInsert: {
            businessId,
            type: "income" as const,
            name: c.name,
            color: c.color,
            isDefault: true,
          },
        },
        upsert: true,
      },
    })),
  ];

  await CategoryModel.bulkWrite(ops);
}
