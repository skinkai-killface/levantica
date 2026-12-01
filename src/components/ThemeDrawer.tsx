import React, { useState } from "react";
import {
  Check,
  Image as ImageIcon,
  Monitor,
  Moon,
  RefreshCw,
  Sparkles,
  Sun,
  X,
} from "lucide-react";
import type {
  ContrastLevel,
  CursorStyle,
  MaterialYouTheme,
  SchemeVariant,
  TerminalSettings,
  ThemeMode,
  WallpaperPaletteResult,
} from "../types";
import { useRipple } from "./Ripple";

interface ThemeDrawerProps {
  isOpen: boolean;
  settings: TerminalSettings;
  theme: MaterialYouTheme;
  wallpaper: WallpaperPaletteResult | null;
  wallpaperError: string | null;
  isSyncingWallpaper: boolean;
  onClose: () => void;
  onUpdateSettings: (patch: Partial<TerminalSettings>) => void;
  onSyncWallpaper: (customPath?: string) => void;
}

const PRESET_SEEDS = [
  { name: "Violet", hex: "#8B5CF6" },
  { name: "Ocean", hex: "#3B82F6" },
  { name: "Emerald", hex: "#10B981" },
  { name: "Amber", hex: "#F59E0B" },
  { name: "Coral", hex: "#F43F5E" },
  { name: "Teal", hex: "#14B8A6" },
];

const MODE_OPTIONS: { value: ThemeMode; label: string; icon: React.ReactNode }[] = [
  { value: "dark", label: "Dark", icon: <Moon size={14} /> },
  { value: "light", label: "Light", icon: <Sun size={14} /> },
  { value: "system", label: "System", icon: <Monitor size={14} /> },
];

const CONTRAST_OPTIONS: { value: ContrastLevel; label: string }[] = [
  { value: "standard", label: "Standard" },
  { value: "medium", label: "Medium" },
  { value: "high", label: "High" },
];

const VARIANT_OPTIONS: { value: SchemeVariant; label: string }[] = [
  { value: "tonalSpot", label: "Tonal Spot" },
  { value: "vibrant", label: "Vibrant" },
  { value: "expressive", label: "Expressive" },
  { value: "neutral", label: "Neutral" },
];

const CURSOR_STYLE_OPTIONS: { value: CursorStyle; label: string }[] = [
  { value: "bar", label: "Bar" },
  { value: "block", label: "Block" },
  { value: "underline", label: "Underline" },
];

const FONT_PRESETS = [
  '"JetBrains Mono", "Fira Code", "Cascadia Code", monospace',
  '"Fira Code", "JetBrains Mono", monospace',
  '"Cascadia Code", "JetBrains Mono", monospace',
  '"Noto Sans Mono", monospace',
];

function M3ChoiceButton({
  selected,
  onClick,
  children,
}: {
  selected: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  const { onPointerDown, rippleElements } = useRipple();
  return (
    <button
      type="button"
      className={`m3-segmented-btn ${selected ? "is-selected" : ""}`}
      onPointerDown={onPointerDown}
      onClick={onClick}
    >
      {rippleElements}
      <span className="m3-state-layer" />
      <span className="m3-segmented-content">{children}</span>
    </button>
  );
}

export function ThemeDrawer({
  isOpen,
  settings,
  theme,
  wallpaper,
  wallpaperError,
  isSyncingWallpaper,
  onClose,
  onUpdateSettings,
  onSyncWallpaper,
}: ThemeDrawerProps) {
  const [customPath, setCustomPath] = useState("");

  if (!isOpen) return null;

  const extractedColors = wallpaper?.extractedColors ?? [];
  const ansiPairs = [
    ["black", theme.xtermTheme.black, theme.xtermTheme.brightBlack],
    ["red", theme.xtermTheme.red, theme.xtermTheme.brightRed],
    ["green", theme.xtermTheme.green, theme.xtermTheme.brightGreen],
    ["yellow", theme.xtermTheme.yellow, theme.xtermTheme.brightYellow],
    ["blue", theme.xtermTheme.blue, theme.xtermTheme.brightBlue],
    ["magenta", theme.xtermTheme.magenta, theme.xtermTheme.brightMagenta],
    ["cyan", theme.xtermTheme.cyan, theme.xtermTheme.brightCyan],
    ["white", theme.xtermTheme.white, theme.xtermTheme.brightWhite],
  ] as const;

  return (
    <aside className="m3-drawer" aria-label="Material You студия">
      <div className="m3-drawer-header">
        <div className="m3-drawer-title-group">
          <Sparkles size={18} className="m3-drawer-accent-icon" />
          <div>
            <h2 className="m3-drawer-title">Material You</h2>
            <p className="m3-drawer-subtitle">Динамическая тема и обои</p>
          </div>
        </div>
        <button
          type="button"
          className="m3-icon-btn"
          onClick={onClose}
          aria-label="Закрыть панель"
        >
          <span className="m3-state-layer" />
          <span className="m3-icon-btn-content">
            <X size={16} />
          </span>
        </button>
      </div>

      <div className="m3-drawer-scroll">
        <section className="m3-card">
          <div className="m3-card-row">
            <span className="m3-section-label">Обои рабочего стола</span>
            <button
              type="button"
              className="m3-tonal-chip"
              onClick={() => onSyncWallpaper()}
              disabled={isSyncingWallpaper}
            >
              <RefreshCw
                size={13}
                className={isSyncingWallpaper ? "m3-spin" : ""}
              />
              <span>Обновить</span>
            </button>
          </div>

          {wallpaper?.previewDataUrl ? (
            <div className="m3-wallpaper-preview">
              <img src={wallpaper.previewDataUrl} alt="Текущие обои" />
              <div className="m3-wallpaper-meta">
                <span className="m3-wallpaper-source">{wallpaper.source}</span>
                {wallpaper.wallpaperPath && (
                  <span
                    className="m3-wallpaper-path"
                    title={wallpaper.wallpaperPath}
                  >
                    {wallpaper.wallpaperPath.split("/").pop()}
                  </span>
                )}
              </div>
            </div>
          ) : (
            <div className="m3-wallpaper-empty">
              <ImageIcon size={18} />
              <span>{wallpaper?.source ?? "Источник не определён"}</span>
            </div>
          )}

          {extractedColors.length > 0 && (
            <div className="m3-swatch-block">
              <span className="m3-micro-label">Палитра из обоев</span>
              <div className="m3-swatches">
                {extractedColors.map((hex) => {
                  const active =
                    settings.seedColor.toUpperCase() === hex.toUpperCase();
                  return (
                    <button
                      key={hex}
                      type="button"
                      title={hex}
                      className={`m3-swatch ${active ? "is-active" : ""}`}
                      style={{ backgroundColor: hex }}
                      onClick={() =>
                        onUpdateSettings({
                          seedColor: hex,
                          followWallpaper: true,
                        })
                      }
                    >
                      {active && <Check size={13} />}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          <form
            className="m3-path-form"
            onSubmit={(e) => {
              e.preventDefault();
              if (customPath.trim()) {
                onSyncWallpaper(customPath.trim());
              }
            }}
          >
            <input
              type="text"
              className="m3-text-input"
              placeholder="Путь к изображению (~/...)"
              value={customPath}
              onChange={(e) => setCustomPath(e.target.value)}
            />
            <button type="submit" className="m3-filled-btn">
              Взять
            </button>
          </form>

          {wallpaperError && (
            <p className="m3-error-text">{wallpaperError}</p>
          )}
        </section>

        <section className="m3-card">
          <div className="m3-card-row">
            <span className="m3-section-label">Seed-цвет</span>
            <label className="m3-color-picker-pill" title="Выбрать произвольный цвет">
              <input
                type="color"
                value={theme.seedColor}
                onChange={(e) =>
                  onUpdateSettings({
                    seedColor: e.target.value,
                    followWallpaper: false,
                  })
                }
              />
              <span
                className="m3-color-dot"
                style={{ backgroundColor: theme.seedColor }}
              />
              <span>{theme.seedColor}</span>
            </label>
          </div>
          <div className="m3-swatches">
            {PRESET_SEEDS.map((preset) => {
              const active =
                settings.seedColor.toUpperCase() === preset.hex.toUpperCase();
              return (
                <button
                  key={preset.hex}
                  type="button"
                  title={`${preset.name} (${preset.hex})`}
                  className={`m3-swatch ${active ? "is-active" : ""}`}
                  style={{ backgroundColor: preset.hex }}
                  onClick={() =>
                    onUpdateSettings({
                      seedColor: preset.hex,
                      followWallpaper: false,
                    })
                  }
                >
                  {active && <Check size={13} />}
                </button>
              );
            })}
          </div>
        </section>

        <section className="m3-card">
          <span className="m3-section-label">Тема</span>
          <div className="m3-segmented-group">
            {MODE_OPTIONS.map((opt) => (
              <M3ChoiceButton
                key={opt.value}
                selected={settings.mode === opt.value}
                onClick={() => onUpdateSettings({ mode: opt.value })}
              >
                {opt.icon}
                <span>{opt.label}</span>
              </M3ChoiceButton>
            ))}
          </div>

          <span className="m3-section-label m3-mt">Контрастность</span>
          <div className="m3-segmented-group">
            {CONTRAST_OPTIONS.map((opt) => (
              <M3ChoiceButton
                key={opt.value}
                selected={settings.contrast === opt.value}
                onClick={() => onUpdateSettings({ contrast: opt.value })}
              >
                {opt.label}
              </M3ChoiceButton>
            ))}
          </div>

          <span className="m3-section-label m3-mt">Характер палитры</span>
          <div className="m3-chip-grid">
            {VARIANT_OPTIONS.map((opt) => (
              <button
                key={opt.value}
                type="button"
                className={`m3-filter-chip ${
                  settings.schemeVariant === opt.value ? "is-selected" : ""
                }`}
                onClick={() => onUpdateSettings({ schemeVariant: opt.value })}
              >
                {settings.schemeVariant === opt.value && <Check size={13} />}
                <span>{opt.label}</span>
              </button>
            ))}
          </div>
        </section>

        <section className="m3-card">
          <div className="m3-card-row">
            <span className="m3-section-label">Размер шрифта</span>
            <span className="m3-value-badge">{settings.fontSize} px</span>
          </div>
          <input
            type="range"
            className="m3-slider"
            min={11}
            max={24}
            step={1}
            value={settings.fontSize}
            onChange={(e) =>
              onUpdateSettings({ fontSize: Number(e.target.value) })
            }
          />

          <div className="m3-card-row m3-mt">
            <span className="m3-section-label">Прозрачность фона</span>
            <span className="m3-value-badge">
              {Math.round(settings.bgOpacity * 100)}%
            </span>
          </div>
          <input
            type="range"
            className="m3-slider"
            min={0.65}
            max={1}
            step={0.01}
            value={settings.bgOpacity}
            onChange={(e) =>
              onUpdateSettings({ bgOpacity: Number(e.target.value) })
            }
          />

          <div className="m3-card-row m3-mt">
            <span className="m3-section-label">Отступы терминала</span>
            <span className="m3-value-badge">{settings.padding} px</span>
          </div>
          <input
            type="range"
            className="m3-slider"
            min={0}
            max={24}
            step={2}
            value={settings.padding}
            onChange={(e) =>
              onUpdateSettings({ padding: Number(e.target.value) })
            }
          />

          <span className="m3-section-label m3-mt">Семейство шрифтов</span>
          <select
            className="m3-select"
            value={settings.fontFamily}
            onChange={(e) => onUpdateSettings({ fontFamily: e.target.value })}
          >
            {FONT_PRESETS.map((ff) => (
              <option key={ff} value={ff}>
                {ff.split(",")[0].replace(/"/g, "")}
              </option>
            ))}
          </select>

          <span className="m3-section-label m3-mt">Стиль курсора</span>
          <div className="m3-segmented-group">
            {CURSOR_STYLE_OPTIONS.map((opt) => (
              <M3ChoiceButton
                key={opt.value}
                selected={settings.cursorStyle === opt.value}
                onClick={() => onUpdateSettings({ cursorStyle: opt.value })}
              >
                {opt.label}
              </M3ChoiceButton>
            ))}
          </div>

          <span className="m3-section-label m3-mt">Поведение</span>
          <div className="m3-chip-grid">
            <button
              type="button"
              className={`m3-filter-chip ${settings.cursorBlink ? "is-selected" : ""}`}
              onClick={() =>
                onUpdateSettings({ cursorBlink: !settings.cursorBlink })
              }
            >
              {settings.cursorBlink && <Check size={13} />}
              <span>Мигание курсора</span>
            </button>
            <button
              type="button"
              className={`m3-filter-chip ${settings.copyOnSelect ? "is-selected" : ""}`}
              onClick={() =>
                onUpdateSettings({ copyOnSelect: !settings.copyOnSelect })
              }
            >
              {settings.copyOnSelect && <Check size={13} />}
              <span>Copy on select</span>
            </button>
            <button
              type="button"
              className={`m3-filter-chip ${settings.tilingMode ? "is-selected" : ""}`}
              onClick={() =>
                onUpdateSettings({ tilingMode: !settings.tilingMode })
              }
            >
              {settings.tilingMode && <Check size={13} />}
              <span>Tiling WM (Hyprland)</span>
            </button>
            <button
              type="button"
              className={`m3-filter-chip ${settings.autoHideHeader ? "is-selected" : ""}`}
              onClick={() =>
                onUpdateSettings({ autoHideHeader: !settings.autoHideHeader })
              }
            >
              {settings.autoHideHeader && <Check size={13} />}
              <span>Скрывать шапку (1 таб)</span>
            </button>
            <button
              type="button"
              className={`m3-filter-chip ${settings.dimInactivePanes ? "is-selected" : ""}`}
              onClick={() =>
                onUpdateSettings({
                  dimInactivePanes: !settings.dimInactivePanes,
                })
              }
            >
              {settings.dimInactivePanes && <Check size={13} />}
              <span>Приглушать сплиты</span>
            </button>
          </div>
        </section>

        <section className="m3-card">
          <span className="m3-section-label">Tonal Palettes (M3)</span>
          <div className="m3-tonal-rows">
            {(
              [
                ["Primary", theme.tonalPalettes.primary],
                ["Secondary", theme.tonalPalettes.secondary],
                ["Tertiary", theme.tonalPalettes.tertiary],
                ["Neutral", theme.tonalPalettes.neutral],
              ] as const
            ).map(([label, shades]) => (
              <div key={label} className="m3-tonal-row">
                <span className="m3-micro-label">{label}</span>
                <div className="m3-tonal-strip">
                  {shades.map((hex, i) => (
                    <span
                      key={`${label}-${i}`}
                      title={`${label}: ${hex}`}
                      style={{ backgroundColor: hex }}
                    />
                  ))}
                </div>
              </div>
            ))}
          </div>

          <span className="m3-section-label m3-mt">ANSI-палитра терминала</span>
          <div className="m3-ansi-grid">
            {ansiPairs.map(([name, normal, bright]) => (
              <div key={name} className="m3-ansi-pair" title={name}>
                <span style={{ backgroundColor: normal ?? "#888" }} />
                <span style={{ backgroundColor: bright ?? "#ccc" }} />
              </div>
            ))}
          </div>
        </section>
      </div>
    </aside>
  );
}
