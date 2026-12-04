import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import { ThemeSwitcher } from "@/components/layout/theme-switcher";

vi.mock("next-themes", () => ({
  useTheme: () => ({
    theme: "light",
    resolvedTheme: "light",
    setTheme: vi.fn(),
  }),
}));

describe("ThemeSwitcher UI component", () => {
  it("renders accessible theme switcher button", () => {
    render(<ThemeSwitcher />);
    const btn = screen.getByTestId("theme-switcher");
    expect(btn).toBeInTheDocument();
  });
});
