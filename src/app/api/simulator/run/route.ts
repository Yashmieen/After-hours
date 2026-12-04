import { TransactionModel } from "@/models";
import {
  apiError,
  apiOk,
  ApiHttpError,
  requireAuthContext,
} from "@/lib/auth/context";
import { simulatorInputSchema } from "@/lib/validations/schemas";
import { runWhatIfSimulation } from "@/services/what-if-simulator.service";

export async function POST(request: Request) {
  try {
    const { business } = await requireAuthContext();
    const body = await request.json();
    const parsed = simulatorInputSchema.safeParse(body);
    if (!parsed.success) {
      throw new ApiHttpError(
        400,
        "VALIDATION_ERROR",
        parsed.error.issues[0]?.message || "Invalid simulation parameters"
      );
    }

    const transactions = await TransactionModel.find({
      businessId: business!._id,
    }).lean();

    const result = runWhatIfSimulation({
      initialCashMinor: business!.initialCashMinor,
      transactions,
      input: parsed.data,
    });

    return apiOk({
      currency: business!.currency,
      simulation: result,
    });
  } catch (err) {
    return apiError(err);
  }
}
