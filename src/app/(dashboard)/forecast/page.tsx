import { CashFlowIntelligenceView } from "@/components/cash-flow/cash-flow-view";

export default function ForecastPage() {
  return <CashFlowIntelligenceView defaultHorizon={30} forecastFocused={true} />;
}
