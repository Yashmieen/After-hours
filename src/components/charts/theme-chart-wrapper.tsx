"use client";

import * as React from "react";
import { useTheme } from "next-themes";

const emptySubscribe = () => () => {};

export function useChartColors() {
  const { resolvedTheme } = useTheme();
  const mounted = React.useSyncExternalStore(
    emptySubscribe,
    () => true,
    () => false
  );

  const isDark = mounted && resolvedTheme === "dark";

  return {
    isDark,
    grid: isDark ? "#35342F" : "#EAE8DF",
    axis: isDark ? "#AAA79D" : "#77756D",
    tooltipBg: isDark ? "#262626" : "#FFFFFF",
    tooltipBorder: isDark ? "#35342F" : "#EAE8DF",
    tooltipText: isDark ? "#F7F6F2" : "#24231F",
    primary: isDark ? "#F2C14E" : "#E5AC18",
    primaryHover: isDark ? "#FFD166" : "#C9930D",
    secondaryNeutral: isDark ? "#7E7B72" : "#5F5C53",
    success: isDark ? "#45B985" : "#21865B",
    warning: isDark ? "#F2C14E" : "#D99A13",
    danger: isDark ? "#F07171" : "#D94B4B",
    info: isDark ? "#8FA3B8" : "#4D6B8A",
    palette: isDark
      ? ["#F2C14E", "#45B985", "#8FA3B8", "#D9A036", "#F07171", "#B8B4A8"]
      : ["#E5AC18", "#21865B", "#4D6B8A", "#9E7818", "#D94B4B", "#6B685E"],
  };
}
