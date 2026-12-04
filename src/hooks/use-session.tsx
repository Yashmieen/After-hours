"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { apiFetch } from "@/lib/utils/api-client";
import type { DateRangePreset } from "@/services/financial-calculation.service";

export interface SessionUser {
  id: string;
  name: string;
  email: string;
  role: string;
}

export interface SessionBusiness {
  id: string;
  name: string;
  businessType: string;
  industry: string;
  country: string;
  currency: string;
  financialYearStartMonth: number;
  initialCashMinor: number;
  monthlyRevenueEstimateMinor: number;
  employeeCount: number;
  onboardingCompleted: boolean;
}

interface AppContextValue {
  user: SessionUser | null;
  business: SessionBusiness | null;
  loadingSession: boolean;
  refreshSession: () => Promise<void>;
  dateRange: DateRangePreset;
  setDateRange: (range: DateRangePreset) => void;
  customStart: string;
  setCustomStart: (val: string) => void;
  customEnd: string;
  setCustomEnd: (val: string) => void;
}

const AppContext = React.createContext<AppContextValue>({
  user: null,
  business: null,
  loadingSession: true,
  refreshSession: async () => {},
  dateRange: "this_month",
  setDateRange: () => {},
  customStart: "",
  setCustomStart: () => {},
  customEnd: "",
  setCustomEnd: () => {},
});

export function AppSessionProvider({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const [user, setUser] = React.useState<SessionUser | null>(null);
  const [business, setBusiness] = React.useState<SessionBusiness | null>(null);
  const [loadingSession, setLoadingSession] = React.useState(true);
  const [dateRange, setDateRange] = React.useState<DateRangePreset>("this_month");
  const [customStart, setCustomStart] = React.useState("");
  const [customEnd, setCustomEnd] = React.useState("");

  const refreshSession = React.useCallback(async () => {
    try {
      const data = await apiFetch<{
        authenticated: boolean;
        user: SessionUser | null;
        business: SessionBusiness | null;
        onboardingRequired?: boolean;
      }>("/api/auth/session");

      if (!data.authenticated || !data.user) {
        setUser(null);
        setBusiness(null);
        router.replace("/login");
        return;
      }

      setUser(data.user);
      setBusiness(data.business);

      if (data.onboardingRequired) {
        router.replace("/onboarding");
      }
    } catch {
      router.replace("/login");
    } finally {
      setLoadingSession(false);
    }
  }, [router]);

  React.useEffect(() => {
    const t = setTimeout(() => {
      void refreshSession();
    }, 0);
    return () => clearTimeout(t);
  }, [refreshSession]);

  return (
    <AppContext.Provider
      value={{
        user,
        business,
        loadingSession,
        refreshSession,
        dateRange,
        setDateRange,
        customStart,
        setCustomStart,
        customEnd,
        setCustomEnd,
      }}
    >
      {children}
    </AppContext.Provider>
  );
}

export function useAppSession() {
  return React.useContext(AppContext);
}
