"use client";

import * as React from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  Activity,
  AlertTriangle,
  ArrowDownUp,
  BadgeIndianRupee,
  BarChart3,
  Bell,
  Bot,
  Briefcase,
  Building2,
  CheckCheck,
  ChevronLeft,
  ChevronRight,
  FileSpreadsheet,
  FileText,
  FlaskConical,
  HeartPulse,
  LayoutDashboard,
  Lightbulb,
  LogOut,
  Menu,
  Package,
  Search,
  Settings,
  TrendingDown,
  TrendingUp,
  Users,
  Wallet,
  X,
} from "lucide-react";
import { cn } from "@/lib/utils/cn";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { ThemeSwitcher } from "@/components/layout/theme-switcher";
import { useAppSession } from "@/hooks/use-session";
import { apiFetch } from "@/lib/utils/api-client";
import { useToast } from "@/components/ui/toast";
import type { DateRangePreset } from "@/services/financial-calculation.service";

interface NavItem {
  label: string;
  href: string;
  icon: React.ComponentType<{ className?: string }>;
}

interface NavGroup {
  section: string;
  items: NavItem[];
}

const NAV_GROUPS: NavGroup[] = [
  {
    section: "OVERVIEW",
    items: [{ label: "Dashboard", href: "/dashboard", icon: LayoutDashboard }],
  },
  {
    section: "FINANCIAL MANAGEMENT",
    items: [
      { label: "Transactions", href: "/transactions", icon: ArrowDownUp },
      { label: "Income", href: "/income", icon: TrendingUp },
      { label: "Expenses", href: "/expenses", icon: TrendingDown },
      { label: "Cash Flow", href: "/cash-flow", icon: Wallet },
      { label: "Invoices", href: "/invoices", icon: FileText },
      { label: "Customers", href: "/customers", icon: Users },
    ],
  },
  {
    section: "INTELLIGENCE",
    items: [
      { label: "AI Insights", href: "/insights", icon: Lightbulb },
      { label: "Financial Risk", href: "/risks", icon: AlertTriangle },
      { label: "Cash Flow Forecast", href: "/forecast", icon: Activity },
      { label: "Pricing Advisor", href: "/pricing", icon: BadgeIndianRupee },
      { label: "AI CFO Assistant", href: "/assistant", icon: Bot },
      { label: "What-if Simulator", href: "/simulator", icon: FlaskConical },
    ],
  },
  {
    section: "BUSINESS",
    items: [
      { label: "Products", href: "/products", icon: Package },
      { label: "Reports", href: "/reports", icon: FileSpreadsheet },
      { label: "Financial Health", href: "/health", icon: HeartPulse },
    ],
  },
  {
    section: "PREFERENCES",
    items: [
      { label: "Settings", href: "/settings", icon: Settings },
      { label: "Business Profile", href: "/profile", icon: Building2 },
    ],
  },
];

const ROUTE_TITLES: Record<string, { title: string; breadcrumb: string }> = {
  "/dashboard": { title: "Dashboard", breadcrumb: "Overview" },
  "/transactions": { title: "Transactions", breadcrumb: "Financial Management" },
  "/income": { title: "Income & Revenue", breadcrumb: "Financial Management" },
  "/expenses": { title: "Expense Management", breadcrumb: "Financial Management" },
  "/cash-flow": { title: "Cash Flow Intelligence", breadcrumb: "Financial Management" },
  "/invoices": { title: "Invoices & Billing", breadcrumb: "Financial Management" },
  "/customers": { title: "Customers & Receivables", breadcrumb: "Financial Management" },
  "/insights": { title: "AI Insights", breadcrumb: "Intelligence" },
  "/risks": { title: "Financial Risk Alerts", breadcrumb: "Intelligence" },
  "/forecast": { title: "Cash Flow Forecast", breadcrumb: "Intelligence" },
  "/pricing": { title: "AI Pricing Advisor", breadcrumb: "Intelligence" },
  "/assistant": { title: "AI CFO Assistant", breadcrumb: "Intelligence" },
  "/simulator": { title: "What-if Simulator", breadcrumb: "Intelligence" },
  "/products": { title: "Products & SKUs", breadcrumb: "Business" },
  "/reports": { title: "Financial Reports", breadcrumb: "Business" },
  "/health": { title: "Financial Health Score", breadcrumb: "Business" },
  "/settings": { title: "Settings", breadcrumb: "Preferences" },
  "/profile": { title: "Business Profile", breadcrumb: "Preferences" },
};

interface NotificationItem {
  id: string;
  title: string;
  message: string;
  severity: "info" | "warning" | "danger" | "success";
  read: boolean;
  link: string;
  createdAt: string;
}

interface SearchHit {
  kind: string;
  id: string;
  title: string;
  subtitle: string;
  href: string;
}

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const { toast } = useToast();
  const {
    user,
    business,
    loadingSession,
    dateRange,
    setDateRange,
    customStart,
    setCustomStart,
    customEnd,
    setCustomEnd,
  } = useAppSession();

  const [collapsed, setCollapsed] = React.useState(false);
  const [mobileOpen, setMobileOpen] = React.useState(false);
  const [notifications, setNotifications] = React.useState<NotificationItem[]>([]);
  const [unreadCount, setUnreadCount] = React.useState(0);
  const [searchQuery, setSearchQuery] = React.useState("");
  const [searchResults, setSearchResults] = React.useState<SearchHit[]>([]);
  const [searchOpen, setSearchOpen] = React.useState(false);

  const loadNotifications = React.useCallback(async () => {
    try {
      const res = await apiFetch<{
        unreadCount: number;
        notifications: NotificationItem[];
      }>("/api/notifications");
      setNotifications(res.notifications);
      setUnreadCount(res.unreadCount);
    } catch {
      // Ignore silent background notification poll errors
    }
  }, []);

  React.useEffect(() => {
    if (!loadingSession && business) {
      const t = setTimeout(() => {
        void loadNotifications();
      }, 0);
      return () => clearTimeout(t);
    }
  }, [loadingSession, business, pathname, loadNotifications]);

  React.useEffect(() => {
    const trimmed = searchQuery.trim();
    if (trimmed.length < 2) {
      return;
    }
    const timer = setTimeout(async () => {
      try {
        const res = await apiFetch<{ results: SearchHit[] }>(
          `/api/search?q=${encodeURIComponent(trimmed)}`
        );
        setSearchResults(res.results);
      } catch {
        setSearchResults([]);
      }
    }, 220);
    return () => clearTimeout(timer);
  }, [searchQuery]);

  const handleMarkAllRead = async () => {
    try {
      await apiFetch("/api/notifications", {
        method: "PATCH",
        body: JSON.stringify({ markAllRead: true }),
      });
      setNotifications((prev) => prev.map((n) => ({ ...n, read: true })));
      setUnreadCount(0);
    } catch (err) {
      toast({
        title: "Error",
        description: err instanceof Error ? err.message : "Failed to update notifications",
        variant: "error",
      });
    }
  };

  const handleLogout = async () => {
    await apiFetch("/api/auth/logout", { method: "POST" });
    router.replace("/login");
  };

  const routeMeta = ROUTE_TITLES[pathname] ?? {
    title: "Personal AI CFO",
    breadcrumb: "Workspace",
  };

  const initials = (user?.name || "AI")
    .split(" ")
    .map((p) => p[0])
    .slice(0, 2)
    .join("")
    .toUpperCase();

  const renderNavContent = (isMobile = false) => (
    <div className="flex h-full flex-col">
      {/* Brand header */}
      <div className="flex h-16 items-center justify-between border-b border-border px-4 shrink-0">
        <Link
          href="/dashboard"
          className="flex items-center gap-2.5 min-w-0"
          onClick={() => isMobile && setMobileOpen(false)}
        >
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-primary text-primary-foreground shadow-xs">
            <BarChart3 className="h-5 w-5" />
          </div>
          {(!collapsed || isMobile) && (
            <div className="min-w-0">
              <p className="truncate text-sm font-semibold tracking-tight text-foreground">
                Personal AI CFO
              </p>
              <p className="truncate text-[11px] text-secondary-text">
                {business?.name || "Financial Intelligence"}
              </p>
            </div>
          )}
        </Link>
        {isMobile ? (
          <Button
            variant="ghost"
            size="icon"
            onClick={() => setMobileOpen(false)}
            aria-label="Close navigation"
          >
            <X className="h-4 w-4" />
          </Button>
        ) : (
          <Button
            variant="ghost"
            size="icon"
            className="hidden lg:inline-flex h-8 w-8"
            onClick={() => setCollapsed((c) => !c)}
            aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
          >
            {collapsed ? (
              <ChevronRight className="h-4 w-4" />
            ) : (
              <ChevronLeft className="h-4 w-4" />
            )}
          </Button>
        )}
      </div>

      {/* Navigation groups */}
      <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-5">
        {NAV_GROUPS.map((group) => (
          <div key={group.section} className="space-y-1">
            {(!collapsed || isMobile) && (
              <p className="px-2.5 pb-1 text-[10px] font-semibold uppercase tracking-[0.08em] text-secondary-text/85">
                {group.section}
              </p>
            )}
            {group.items.map((item) => {
              const active =
                pathname === item.href || pathname.startsWith(`${item.href}/`);
              const Icon = item.icon;
              const linkNode = (
                <Link
                  key={item.href}
                  href={item.href}
                  onClick={() => isMobile && setMobileOpen(false)}
                  className={cn(
                    "flex items-center gap-3 rounded-lg px-2.5 py-2 text-sm transition-all duration-150",
                    active
                      ? "bg-primary text-primary-foreground font-semibold shadow-xs"
                      : "font-medium text-secondary-text hover:bg-muted hover:text-foreground",
                    collapsed && !isMobile && "justify-center px-0"
                  )}
                >
                  <Icon className="h-4 w-4 shrink-0" />
                  {(!collapsed || isMobile) && (
                    <span className="truncate">{item.label}</span>
                  )}
                </Link>
              );

              if (collapsed && !isMobile) {
                return (
                  <Tooltip key={item.href}>
                    <TooltipTrigger asChild>{linkNode}</TooltipTrigger>
                    <TooltipContent side="right">{item.label}</TooltipContent>
                  </Tooltip>
                );
              }
              return linkNode;
            })}
          </div>
        ))}
      </nav>
    </div>
  );

  return (
    <div className="flex min-h-screen w-full bg-background text-foreground">
      {/* Desktop Sidebar */}
      <aside
        className={cn(
          "hidden lg:flex flex-col border-r border-border bg-surface transition-all duration-200 shrink-0 sticky top-0 h-screen",
          collapsed ? "w-[70px]" : "w-64"
        )}
      >
        {renderNavContent(false)}
      </aside>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-black/50 backdrop-blur-xs"
            onClick={() => setMobileOpen(false)}
          />
          <aside className="relative z-10 flex w-72 max-w-[85vw] flex-col border-r border-border bg-surface h-full shadow-xl">
            {renderNavContent(true)}
          </aside>
        </div>
      )}

      {/* Main Content Column */}
      <div className="flex flex-1 flex-col min-w-0">
        {/* Top Bar */}
        <header className="sticky top-0 z-30 flex h-16 items-center justify-between gap-3 border-b border-border bg-surface/90 backdrop-blur-md px-4 lg:px-6">
          <div className="flex items-center gap-3 min-w-0">
            <Button
              variant="outline"
              size="icon"
              className="lg:hidden shrink-0"
              onClick={() => setMobileOpen(true)}
              aria-label="Open navigation menu"
            >
              <Menu className="h-4 w-4" />
            </Button>
            <div className="min-w-0">
              <div className="hidden sm:flex items-center gap-1.5 text-[11px] text-secondary-text">
                <span>{business?.name || "Workspace"}</span>
                <span>/</span>
                <span>{routeMeta.breadcrumb}</span>
              </div>
              <h1 className="truncate text-base sm:text-lg font-semibold tracking-tight">
                {routeMeta.title}
              </h1>
            </div>
          </div>

          <div className="flex items-center gap-2 sm:gap-2.5">
            {/* Global Search */}
            <div className="relative hidden md:block w-56 lg:w-64">
              <Search className="pointer-events-none absolute left-2.5 top-2.5 h-4 w-4 text-secondary-text" />
              <Input
                value={searchQuery}
                onChange={(e) => {
                  const val = e.target.value;
                  setSearchQuery(val);
                  if (val.trim().length < 2) {
                    setSearchResults([]);
                  }
                  setSearchOpen(true);
                }}
                onFocus={() => setSearchOpen(true)}
                onBlur={() => setTimeout(() => setSearchOpen(false), 180)}
                placeholder="Search ledger, invoices..."
                className="pl-8 h-9 bg-background"
              />
              {searchOpen && searchQuery.trim().length >= 2 && (
                <div className="absolute right-0 top-11 z-50 w-80 rounded-xl border border-border bg-elevated p-2 shadow-xl">
                  {searchResults.length === 0 ? (
                    <p className="p-3 text-xs text-secondary-text text-center">
                      No matching records found
                    </p>
                  ) : (
                    <div className="space-y-1 max-h-72 overflow-y-auto">
                      {searchResults.map((hit) => (
                        <button
                          key={`${hit.kind}-${hit.id}`}
                          type="button"
                          onMouseDown={() => {
                            router.push(hit.href);
                            setSearchOpen(false);
                            setSearchQuery("");
                          }}
                          className="flex w-full items-center justify-between rounded-lg px-2.5 py-2 text-left hover:bg-muted cursor-pointer"
                        >
                          <div className="min-w-0 pr-2">
                            <p className="truncate text-sm font-medium">
                              {hit.title}
                            </p>
                            <p className="truncate text-xs text-secondary-text">
                              {hit.subtitle}
                            </p>
                          </div>
                          <Badge variant="secondary" className="shrink-0 text-[10px]">
                            {hit.kind}
                          </Badge>
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* Global Date Range Selector */}
            <Select
              value={dateRange}
              onValueChange={(v) => setDateRange(v as DateRangePreset)}
            >
              <SelectTrigger className="w-[125px] sm:w-[148px] h-9 bg-background">
                <SelectValue placeholder="Date range" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="today">Today</SelectItem>
                <SelectItem value="this_week">This week</SelectItem>
                <SelectItem value="this_month">This month</SelectItem>
                <SelectItem value="last_month">Last month</SelectItem>
                <SelectItem value="last_3_months">Last 3 months</SelectItem>
                <SelectItem value="this_year">This year</SelectItem>
                <SelectItem value="custom">Custom range</SelectItem>
              </SelectContent>
            </Select>

            {/* Notification Center */}
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button
                  variant="outline"
                  size="icon"
                  className="relative"
                  aria-label="Notifications"
                >
                  <Bell className="h-4 w-4" />
                  {unreadCount > 0 && (
                    <span className="absolute -right-1 -top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-danger px-1 text-[10px] font-bold text-white">
                      {unreadCount > 9 ? "9+" : unreadCount}
                    </span>
                  )}
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-80 sm:w-96 p-0">
                <div className="flex items-center justify-between border-b border-border px-3.5 py-2.5">
                  <span className="text-sm font-semibold">Notifications</span>
                  {unreadCount > 0 && (
                    <button
                      type="button"
                      onClick={handleMarkAllRead}
                      className="inline-flex items-center gap-1 text-xs font-medium text-primary-text hover:underline cursor-pointer"
                    >
                      <CheckCheck className="h-3.5 w-3.5" />
                      Mark all read
                    </button>
                  )}
                </div>
                <div className="max-h-80 overflow-y-auto divide-y divide-border">
                  {notifications.length === 0 ? (
                    <p className="p-6 text-center text-xs text-secondary-text">
                      You are all caught up. No active notifications.
                    </p>
                  ) : (
                    notifications.map((n) => (
                      <button
                        key={n.id}
                        type="button"
                        onClick={async () => {
                          if (!n.read) {
                            await apiFetch("/api/notifications", {
                              method: "PATCH",
                              body: JSON.stringify({ id: n.id, read: true }),
                            }).catch(() => {});
                            setNotifications((prev) =>
                              prev.map((x) =>
                                x.id === n.id ? { ...x, read: true } : x
                              )
                            );
                            setUnreadCount((c) => Math.max(0, c - 1));
                          }
                          router.push(n.link);
                        }}
                        className={cn(
                          "flex w-full flex-col gap-1 px-3.5 py-3 text-left transition-colors hover:bg-muted cursor-pointer",
                          !n.read && "bg-primary-soft/40"
                        )}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-semibold text-foreground line-clamp-1">
                            {n.title}
                          </span>
                          <Badge
                            variant={
                              n.severity === "danger"
                                ? "danger"
                                : n.severity === "warning"
                                ? "warning"
                                : "info"
                            }
                            className="shrink-0 text-[10px]"
                          >
                            {n.severity}
                          </Badge>
                        </div>
                        <p className="text-xs text-secondary-text line-clamp-2">
                          {n.message}
                        </p>
                      </button>
                    ))
                  )}
                </div>
              </DropdownMenuContent>
            </DropdownMenu>

            {/* Theme Switcher */}
            <ThemeSwitcher compact />

            {/* User Account Menu */}
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button
                  variant="outline"
                  size="sm"
                  className="gap-2 pl-1.5 pr-2.5"
                  aria-label="Account menu"
                >
                  <span className="flex h-6 w-6 items-center justify-center rounded-md bg-primary text-[11px] font-bold text-primary-foreground">
                    {initials}
                  </span>
                  <span className="hidden xl:inline max-w-[110px] truncate text-xs font-medium">
                    {user?.name || "Account"}
                  </span>
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-56">
                <DropdownMenuLabel>
                  <p className="text-sm font-medium text-foreground truncate">
                    {user?.name || "Founder"}
                  </p>
                  <p className="text-xs font-normal text-secondary-text truncate">
                    {user?.email}
                  </p>
                </DropdownMenuLabel>
                <DropdownMenuSeparator />
                <DropdownMenuItem onClick={() => router.push("/profile")}>
                  <Briefcase className="h-4 w-4" />
                  Business Profile
                </DropdownMenuItem>
                <DropdownMenuItem onClick={() => router.push("/settings")}>
                  <Settings className="h-4 w-4" />
                  Settings & Thresholds
                </DropdownMenuItem>
                <DropdownMenuSeparator />
                <DropdownMenuItem
                  onClick={handleLogout}
                  className="text-danger focus:text-danger"
                >
                  <LogOut className="h-4 w-4" />
                  Sign out
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        </header>

        {/* Optional Custom Date Range Bar */}
        {dateRange === "custom" && (
          <div className="border-b border-border bg-surface/70 px-4 lg:px-6 py-2 flex flex-wrap items-center gap-2 text-xs">
            <span className="font-medium text-secondary-text">Custom Range:</span>
            <Input
              type="date"
              value={customStart}
              onChange={(e) => setCustomStart(e.target.value)}
              className="h-8 w-36 text-xs"
              aria-label="Custom range start"
            />
            <span className="text-secondary-text">to</span>
            <Input
              type="date"
              value={customEnd}
              onChange={(e) => setCustomEnd(e.target.value)}
              className="h-8 w-36 text-xs"
              aria-label="Custom range end"
            />
          </div>
        )}

        {/* Page Body */}
        <main className="flex-1 p-4 sm:p-6 max-w-[1440px] w-full mx-auto">
          {children}
        </main>
      </div>
    </div>
  );
}
