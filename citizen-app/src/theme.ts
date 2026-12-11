import { Platform } from "react-native";

export const citizenHeadingFont = Platform.OS === "web" ? "Outfit, system-ui" : undefined;
export const citizenBodyFont = Platform.OS === "web" ? "Plus Jakarta Sans, system-ui" : undefined;

export const COMMAND_THEME = {
  canvasBg: "#f8fafc",
  surface: "#ffffff",
  surfaceMuted: "#f8fafc",
  skyTint: "#eff6ff",
  skySoft: "#dbeafe",
  skyBorder: "#bfdbfe",
  border: "#e2e8f0",
  borderStrong: "#cbd5e1",

  primary: "#1d4ed8",
  primaryDark: "#1e40af",
  primaryDeep: "#1e3a8a",
  primaryText: "#1e40af",

  ink: "#0f172a",
  inkSecondary: "#334155",
  inkMuted: "#475569",
  inkSubtle: "#64748b",

  successBg: "#ecfdf5",
  successBorder: "#a7f3d0",
  successText: "#047857",

  warnBg: "#fffbeb",
  warnBorder: "#fde68a",
  warnText: "#b45309",

  dangerBg: "#fff1f2",
  dangerBorder: "#fecdd3",
  dangerText: "#be123c",
} as const;
