import { apiError, apiOk, requireAuthContext } from "@/lib/auth/context";
import {
  createBusinessTransaction,
  queryBusinessTransactions,
} from "@/lib/transactions/tx-helpers";

export async function GET(request: Request) {
  try {
    const { business } = await requireAuthContext();
    const { searchParams } = new URL(request.url);
    const result = await queryBusinessTransactions(business!._id, searchParams);
    return apiOk({ ...result, currency: business!.currency });
  } catch (err) {
    return apiError(err);
  }
}

export async function POST(request: Request) {
  try {
    const { user, business } = await requireAuthContext();
    const body = await request.json();
    const created = await createBusinessTransaction({
      business: business!,
      user,
      rawBody: body,
    });
    return apiOk(created, 201);
  } catch (err) {
    return apiError(err);
  }
}
