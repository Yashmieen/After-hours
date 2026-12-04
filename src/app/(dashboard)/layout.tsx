import * as React from "react";
import { AppSessionProvider } from "@/hooks/use-session";
import { AppShell } from "@/components/layout/app-shell";
import { PageLoadingSkeleton } from "@/components/ui/states";

export default function DashboardGroupLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <React.Suspense
      fallback={
        <div className="p-6">
          <PageLoadingSkeleton rows={5} />
        </div>
      }
    >
      <AppSessionProvider>
        <AppShell>{children}</AppShell>
      </AppSessionProvider>
    </React.Suspense>
  );
}
