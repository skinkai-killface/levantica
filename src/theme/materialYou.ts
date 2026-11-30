import {
  Blend,
  DynamicScheme,
  Hct,
  MaterialDynamicColors,
  SchemeExpressive,
  SchemeNeutral,
  SchemeTonalSpot,
  SchemeVibrant,
  argbFromHex,
  blueFromArgb,
  greenFromArgb,
  hexFromArgb,
  redFromArgb,
} from "@material/material-color-utilities";
import type { ITheme } from "@xterm/xterm";
import type {
  ContrastLevel,
  MaterialYouTheme,
  SchemeVariant,
  ThemeMode,
} from "../types";

const CONTRAST_MAP: Record<ContrastLevel, number> = {
  standard: 0.0,
  medium: 0.5,
  high: 1.0,
};

const PALETTE_TONES = [10, 20, 30, 40, 50, 60, 70, 80, 90, 95, 99];

function contrastToNumber(contrast: ContrastLevel): number {
  return CONTRAST_MAP[contrast] ?? 0.0;
}

export function resolveIsDark(mode: ThemeMode): boolean {
  if (mode === "dark") return true;
  if (mode === "light") return false;
  if (typeof window !== "undefined" && window.matchMedia) {
    return window.matchMedia("(prefers-color-scheme: dark)").matches;
  }
  return true;
}

function createScheme(
  seedHex: string,
  isDark: boolean,
  contrast: ContrastLevel,
  variant: SchemeVariant
): DynamicScheme {
  const argb = argbFromHex(normalizeHex(seedHex));
  const hct = Hct.fromInt(argb);
  const contrastNum = contrastToNumber(contrast);

  switch (variant) {
    case "vibrant":
      return new SchemeVibrant(hct, isDark, contrastNum);
    case "expressive":
      return new SchemeExpressive(hct, isDark, contrastNum);
    case "neutral":
      return new SchemeNeutral(hct, isDark, contrastNum);
    case "tonalSpot":
    default:
      return new SchemeTonalSpot(hct, isDark, contrastNum);
  }
}

export function normalizeHex(input: string): string {
  const cleaned = input.trim().replace(/^#/, "");
  if (/^[0-9a-fA-F]{6}$/.test(cleaned)) {
    return `#${cleaned.toUpperCase()}`;
  }
  if (/^[0-9a-fA-F]{3}$/.test(cleaned)) {
    const expanded = cleaned
      .split("")
      .map((c) => c + c)
      .join("");
    return `#${expanded.toUpperCase()}`;
  }
  return "#7C4DFF";
}

function hexToRgbTuple(hex: string): string {
  const argb = argbFromHex(hex);
  return `${redFromArgb(argb)}, ${greenFromArgb(argb)}, ${blueFromArgb(argb)}`;
}

function hexToRgba(hex: string, alpha: number): string {
  const argb = argbFromHex(hex);
  return `rgba(${redFromArgb(argb)}, ${greenFromArgb(argb)}, ${blueFromArgb(argb)}, ${alpha})`;
}

function harmonizeAnsiColor(
  baseHex: string,
  seedArgb: number,
  isDark: boolean,
  contrast: ContrastLevel,
  bright: boolean
): string {
  const harmonizedArgb = Blend.harmonize(argbFromHex(baseHex), seedArgb);
  const hct = Hct.fromInt(harmonizedArgb);

  const contrastDelta = contrast === "high" ? 7 : contrast === "medium" ? 3.5 : 0;
  const targetTone = isDark
    ? (bright ? 85 : 75) + contrastDelta
    : (bright ? 33 : 42) - contrastDelta;

  const targetChroma = Math.max(hct.chroma, bright ? 52 : 44);
  const adapted = Hct.from(
    hct.hue,
    targetChroma,
    Math.max(12, Math.min(95, targetTone))
  );
  return hexFromArgb(adapted.toInt());
}

export function generateMaterialYouTheme(
  seedColor: string,
  mode: ThemeMode,
  contrast: ContrastLevel,
  variant: SchemeVariant
): MaterialYouTheme {
  const normalizedSeed = normalizeHex(seedColor);
  const isDark = resolveIsDark(mode);
  const scheme = createScheme(normalizedSeed, isDark, contrast, variant);
  const seedArgb = argbFromHex(normalizedSeed);

  const roleEntries = [
    ["primary", MaterialDynamicColors.primary],
    ["on-primary", MaterialDynamicColors.onPrimary],
    ["primary-container", MaterialDynamicColors.primaryContainer],
    ["on-primary-container", MaterialDynamicColors.onPrimaryContainer],
    ["inverse-primary", MaterialDynamicColors.inversePrimary],
    ["secondary", MaterialDynamicColors.secondary],
    ["on-secondary", MaterialDynamicColors.onSecondary],
    ["secondary-container", MaterialDynamicColors.secondaryContainer],
    ["on-secondary-container", MaterialDynamicColors.onSecondaryContainer],
    ["tertiary", MaterialDynamicColors.tertiary],
    ["on-tertiary", MaterialDynamicColors.onTertiary],
    ["tertiary-container", MaterialDynamicColors.tertiaryContainer],
    ["on-tertiary-container", MaterialDynamicColors.onTertiaryContainer],
    ["error", MaterialDynamicColors.error],
    ["on-error", MaterialDynamicColors.onError],
    ["error-container", MaterialDynamicColors.errorContainer],
    ["on-error-container", MaterialDynamicColors.onErrorContainer],
    ["background", MaterialDynamicColors.background],
    ["on-background", MaterialDynamicColors.onBackground],
    ["surface", MaterialDynamicColors.surface],
    ["surface-dim", MaterialDynamicColors.surfaceDim],
    ["surface-bright", MaterialDynamicColors.surfaceBright],
    ["surface-container-lowest", MaterialDynamicColors.surfaceContainerLowest],
    ["surface-container-low", MaterialDynamicColors.surfaceContainerLow],
    ["surface-container", MaterialDynamicColors.surfaceContainer],
    ["surface-container-high", MaterialDynamicColors.surfaceContainerHigh],
    ["surface-container-highest", MaterialDynamicColors.surfaceContainerHighest],
    ["on-surface", MaterialDynamicColors.onSurface],
    ["surface-variant", MaterialDynamicColors.surfaceVariant],
    ["on-surface-variant", MaterialDynamicColors.onSurfaceVariant],
    ["inverse-surface", MaterialDynamicColors.inverseSurface],
    ["inverse-on-surface", MaterialDynamicColors.inverseOnSurface],
    ["outline", MaterialDynamicColors.outline],
    ["outline-variant", MaterialDynamicColors.outlineVariant],
    ["surface-tint", MaterialDynamicColors.surfaceTint],
    ["shadow", MaterialDynamicColors.shadow],
    ["scrim", MaterialDynamicColors.scrim],
  ] as const;

  const tokens: Record<string, string> = {};
  for (const [name, dynColor] of roleEntries) {
    tokens[name] = hexFromArgb(dynColor.getArgb(scheme));
  }

  const tonalPalettes = {
    primary: PALETTE_TONES.map((t) => hexFromArgb(scheme.primaryPalette.tone(t))),
    secondary: PALETTE_TONES.map((t) => hexFromArgb(scheme.secondaryPalette.tone(t))),
    tertiary: PALETTE_TONES.map((t) => hexFromArgb(scheme.tertiaryPalette.tone(t))),
    neutral: PALETTE_TONES.map((t) => hexFromArgb(scheme.neutralPalette.tone(t))),
  };

  const termBg = tokens["surface-container-lowest"];
  const termFg = tokens["on-surface"];

  const blackHex = isDark
    ? hexFromArgb(scheme.neutralPalette.tone(18))
    : hexFromArgb(scheme.neutralPalette.tone(20));
  const brightBlackHex = isDark
    ? hexFromArgb(scheme.neutralVariantPalette.tone(54))
    : hexFromArgb(scheme.neutralVariantPalette.tone(46));
  const whiteHex = isDark
    ? hexFromArgb(scheme.neutralPalette.tone(86))
    : hexFromArgb(scheme.neutralPalette.tone(88));
  const brightWhiteHex = isDark
    ? hexFromArgb(scheme.neutralPalette.tone(97))
    : hexFromArgb(scheme.neutralPalette.tone(98));

  const xtermTheme: ITheme = {
    background: termBg,
    foreground: termFg,
    cursor: tokens["primary"],
    cursorAccent: tokens["on-primary"],
    selectionBackground: hexToRgba(tokens["primary"], isDark ? 0.34 : 0.28),
    selectionInactiveBackground: hexToRgba(
      tokens["secondary"],
      isDark ? 0.22 : 0.18
    ),
    black: blackHex,
    brightBlack: brightBlackHex,
    red: harmonizeAnsiColor("#E24B42", seedArgb, isDark, contrast, false),
    brightRed: harmonizeAnsiColor("#FF6B63", seedArgb, isDark, contrast, true),
    green: harmonizeAnsiColor("#2FA660", seedArgb, isDark, contrast, false),
    brightGreen: harmonizeAnsiColor("#56D388", seedArgb, isDark, contrast, true),
    yellow: harmonizeAnsiColor("#D49B24", seedArgb, isDark, contrast, false),
    brightYellow: harmonizeAnsiColor("#F5C451", seedArgb, isDark, contrast, true),
    blue: harmonizeAnsiColor("#4285F4", seedArgb, isDark, contrast, false),
    brightBlue: harmonizeAnsiColor("#78AAFF", seedArgb, isDark, contrast, true),
    magenta: harmonizeAnsiColor("#A94BE0", seedArgb, isDark, contrast, false),
    brightMagenta: harmonizeAnsiColor("#CA83F7", seedArgb, isDark, contrast, true),
    cyan: harmonizeAnsiColor("#1BA6B5", seedArgb, isDark, contrast, false),
    brightCyan: harmonizeAnsiColor("#4AD0DE", seedArgb, isDark, contrast, true),
    white: whiteHex,
    brightWhite: brightWhiteHex,
  };

  return {
    isDark,
    seedColor: normalizedSeed,
    tokens,
    tonalPalettes,
    xtermTheme,
  };
}

export function applyMaterialYouThemeToDocument(
  theme: MaterialYouTheme,
  bgOpacity: number
): void {
  const root = document.documentElement;
  root.style.colorScheme = theme.isDark ? "dark" : "light";
  root.dataset.themeMode = theme.isDark ? "dark" : "light";

  for (const [token, value] of Object.entries(theme.tokens)) {
    root.style.setProperty(`--md-sys-color-${token}`, value);
  }

  root.style.setProperty(
    "--md-sys-color-surface-rgb",
    hexToRgbTuple(theme.tokens["surface"])
  );
  root.style.setProperty(
    "--md-sys-color-surface-container-rgb",
    hexToRgbTuple(theme.tokens["surface-container"])
  );
  root.style.setProperty(
    "--md-sys-color-surface-container-lowest-rgb",
    hexToRgbTuple(theme.tokens["surface-container-lowest"])
  );
  root.style.setProperty(
    "--md-sys-color-primary-rgb",
    hexToRgbTuple(theme.tokens["primary"])
  );
  root.style.setProperty(
    "--md-sys-color-on-surface-rgb",
    hexToRgbTuple(theme.tokens["on-surface"])
  );
  root.style.setProperty(
    "--md-sys-color-secondary-container-rgb",
    hexToRgbTuple(theme.tokens["secondary-container"])
  );
  root.style.setProperty("--terminal-bg-opacity", bgOpacity.toFixed(2));
}
