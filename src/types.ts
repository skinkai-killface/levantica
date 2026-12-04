import type { ITheme } from "@xterm/xterm";

export type ThemeMode = "dark" | "light" | "system";
export type ContrastLevel = "standard" | "medium" | "high";
export type SchemeVariant = "tonalSpot" | "vibrant" | "expressive" | "neutral";
export type SplitDirection = "horizontal" | "vertical";
export type CursorStyle = "bar" | "block" | "underline";

export interface WallpaperPaletteResult {
  seedColor: string;
  extractedColors: string[];
  wallpaperPath: string | null;
  source: string;
  previewDataUrl: string | null;
}

export interface SystemInfo {
  homeDir: string;
  shell: string;
  username: string;
  desktop: string;
  isTilingWm: boolean;
}

export interface SpawnResult {
  sessionId: number;
  shell: string;
  cwd: string;
}

export interface LeafPane {
  type: "leaf";
  id: string;
  sessionId: number | null;
  title: string;
  cwd?: string;
  command?: string[];
}

export interface LaunchOptions {
  cwd: string | null;
  command: string[] | null;
}

export interface SplitPane {
  type: "split";
  id: string;
  direction: SplitDirection;
  ratio: number;
  first: PaneNode;
  second: PaneNode;
}

export type PaneNode = LeafPane | SplitPane;

export interface TabItem {
  id: string;
  title: string;
  customTitle?: string;
  root: PaneNode;
  activePaneId: string;
}

export interface TerminalSettings {
  seedColor: string;
  mode: ThemeMode;
  contrast: ContrastLevel;
  schemeVariant: SchemeVariant;
  fontSize: number;
  fontFamily: string;
  bgOpacity: number;
  followWallpaper: boolean;
  cursorStyle: CursorStyle;
  cursorBlink: boolean;
  copyOnSelect: boolean;
  padding: number;
  tilingMode: boolean;
  autoHideHeader: boolean;
  dimInactivePanes: boolean;
}

export interface MaterialYouTheme {
  isDark: boolean;
  seedColor: string;
  tokens: Record<string, string>;
  tonalPalettes: {
    primary: string[];
    secondary: string[];
    tertiary: string[];
    neutral: string[];
  };
  xtermTheme: ITheme;
}

