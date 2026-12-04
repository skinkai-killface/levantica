import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import { getCurrentWindow } from "@tauri-apps/api/window";
import { HeaderBar } from "./components/HeaderBar";
import { SplitPaneView } from "./components/SplitPaneView";
import { ThemeDrawer } from "./components/ThemeDrawer";
import {
  applyMaterialYouThemeToDocument,
  generateMaterialYouTheme,
} from "./theme/materialYou";
import type {
  LaunchOptions,
  LeafPane,
  SplitDirection,
  SystemInfo,
  TabItem,
  TerminalSettings,
  ThemeMode,
  WallpaperPaletteResult,
} from "./types";
import {
  countLeaves,
  createLeafPane,
  findFirstLeaf,
  findNeighborPane,
  findPaneById,
  nextNodeId,
  removePaneFromTree,
  splitPaneInTree,
  updatePaneInTree,
  updateSplitRatio,
} from "./utils/paneTree";

const SETTINGS_STORAGE_KEY = "levantica.settings.v1";

const DEFAULT_SETTINGS: TerminalSettings = {
  seedColor: "#8B5CF6",
  mode: "dark",
  contrast: "standard",
  schemeVariant: "tonalSpot",
  fontSize: 14,
  fontFamily: '"JetBrains Mono", "Fira Code", "Cascadia Code", monospace',
  bgOpacity: 1.0,
  followWallpaper: true,
  cursorStyle: "bar",
  cursorBlink: true,
  copyOnSelect: false,
  padding: 10,
  tilingMode: false,
  autoHideHeader: false,
  dimInactivePanes: true,
};

function loadInitialSettings(): TerminalSettings {
  try {
    const raw = localStorage.getItem(SETTINGS_STORAGE_KEY);
    if (!raw) return DEFAULT_SETTINGS;
    return { ...DEFAULT_SETTINGS, ...JSON.parse(raw) };
  } catch {
    return DEFAULT_SETTINGS;
  }
}

function createInitialTab(cwd?: string, command?: string[]): TabItem {
  const leaf = createLeafPane("Shell");
  if (cwd) leaf.cwd = cwd;
  if (command && command.length > 0) leaf.command = command;
  return {
    id: nextNodeId("tab"),
    title: command?.[0]?.split("/").pop() || "Shell",
    root: leaf,
    activePaneId: leaf.id,
  };
}

export function App() {
  const [settings, setSettings] = useState<TerminalSettings>(loadInitialSettings);
  const [systemPrefersDark, setSystemPrefersDark] = useState<boolean>(() =>
    window.matchMedia ? window.matchMedia("(prefers-color-scheme: dark)").matches : true
  );
  const [wallpaper, setWallpaper] = useState<WallpaperPaletteResult | null>(null);
  const [wallpaperError, setWallpaperError] = useState<string | null>(null);
  const [isSyncingWallpaper, setIsSyncingWallpaper] = useState(false);
  const [isDrawerOpen, setIsDrawerOpen] = useState(false);
  const [zenMode, setZenMode] = useState(false);
  const configLoadedRef = useRef(false);

  const [tabs, setTabs] = useState<TabItem[]>([]);
  const [activeTabId, setActiveTabId] = useState<string>(() => "");

  const effectiveActiveTabId = useMemo(() => {
    if (tabs.some((t) => t.id === activeTabId)) return activeTabId;
    return tabs[0]?.id ?? "";
  }, [tabs, activeTabId]);

  useEffect(() => {
    if (!activeTabId && tabs[0]) {
      setActiveTabId(tabs[0].id);
    }
  }, [activeTabId, tabs]);

  useEffect(() => {
    invoke<LaunchOptions>("get_launch_options")
      .then((opts) => {
        const first = createInitialTab(
          opts.cwd ?? undefined,
          opts.command ?? undefined
        );
        setTabs([first]);
        setActiveTabId(first.id);
      })
      .catch(() => {
        const first = createInitialTab();
        setTabs([first]);
        setActiveTabId(first.id);
      });
  }, []);

  useEffect(() => {
    invoke<Partial<TerminalSettings> | null>("load_config")
      .then(async (diskConfig) => {
        const hasExplicitTiling =
          diskConfig && typeof diskConfig.tilingMode === "boolean";
        let detectedTiling: boolean | undefined;
        if (!hasExplicitTiling) {
          try {
            const sys = await invoke<SystemInfo>("get_system_info");
            detectedTiling = sys.isTilingWm;
          } catch {
          }
        }
        setSettings((prev) => ({
          ...prev,
          ...(diskConfig ?? {}),
          ...(detectedTiling !== undefined ? { tilingMode: detectedTiling } : {}),
        }));
      })
      .catch(() => {})
      .finally(() => {
        configLoadedRef.current = true;
      });
  }, []);

  useEffect(() => {
    try {
      localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(settings));
    } catch {
    }
    if (configLoadedRef.current) {
      invoke("save_config", { config: settings }).catch(() => {});
    }
  }, [settings]);

  useEffect(() => {
    document.documentElement.style.setProperty(
      "--terminal-padding",
      `${settings.padding}px`
    );
  }, [settings.padding]);

  useEffect(() => {
    if (!window.matchMedia) return;
    const mq = window.matchMedia("(prefers-color-scheme: dark)");
    const listener = (e: MediaQueryListEvent) => setSystemPrefersDark(e.matches);
    mq.addEventListener("change", listener);
    return () => mq.removeEventListener("change", listener);
  }, []);

  const theme = useMemo(
    () =>
      generateMaterialYouTheme(
        settings.seedColor,
        settings.mode,
        settings.contrast,
        settings.schemeVariant
      ),
    [
      settings.seedColor,
      settings.mode,
      settings.contrast,
      settings.schemeVariant,
      systemPrefersDark,
    ]
  );

  useEffect(() => {
    applyMaterialYouThemeToDocument(theme, settings.bgOpacity);
  }, [theme, settings.bgOpacity]);

  const syncFromWallpaper = useCallback(
    async (customPath?: string, applyColor = true) => {
      setIsSyncingWallpaper(true);
      setWallpaperError(null);
      try {
        const result = await invoke<WallpaperPaletteResult>(
          "detect_wallpaper_palette",
          { customPath: customPath ?? null }
        );
        setWallpaper(result);
        if (applyColor && result.seedColor) {
          setSettings((prev) => ({
            ...prev,
            seedColor: result.seedColor,
            followWallpaper: true,
          }));
        }
      } catch (err) {
        setWallpaperError(String(err));
      } finally {
        setIsSyncingWallpaper(false);
      }
    },
    []
  );

  useEffect(() => {
    syncFromWallpaper(undefined, settings.followWallpaper);
  }, []);

  const updateSettings = useCallback((patch: Partial<TerminalSettings>) => {
    setSettings((prev) => ({ ...prev, ...patch }));
  }, []);

  const handleFontSizeStep = useCallback((delta: number) => {
    setSettings((prev) => ({
      ...prev,
      fontSize:
        delta === 0
          ? DEFAULT_SETTINGS.fontSize
          : Math.min(24, Math.max(11, prev.fontSize + delta)),
    }));
  }, []);

  const resolveLiveCwd = useCallback(async (pane: LeafPane | null) => {
    if (!pane) return undefined;
    if (pane.sessionId !== null) {
      try {
        const live = await invoke<string | null>("pty_get_cwd", {
          sessionId: pane.sessionId,
        });
        if (live) return live;
      } catch {
      }
    }
    return pane.cwd;
  }, []);

  const handleCreateTab = useCallback(async () => {
    const activeTab = tabs.find((t) => t.id === effectiveActiveTabId);
    const activePane = activeTab
      ? findPaneById(activeTab.root, activeTab.activePaneId)
      : null;
    const cwd = await resolveLiveCwd(activePane);
    const newTab = createInitialTab(cwd);
    setTabs((prev) => [...prev, newTab]);
    setActiveTabId(newTab.id);
  }, [tabs, effectiveActiveTabId, resolveLiveCwd]);

  const handleCloseTab = useCallback(
    (tabId: string) => {
      setTabs((prev) => {
        if (prev.length <= 1) return prev;
        const idx = prev.findIndex((t) => t.id === tabId);
        const next = prev.filter((t) => t.id !== tabId);
        if (tabId === effectiveActiveTabId && next.length > 0) {
          const fallback = next[Math.min(idx, next.length - 1)];
          setActiveTabId(fallback.id);
        }
        return next;
      });
    },
    [effectiveActiveTabId]
  );

  const handleRenameTab = useCallback((tabId: string, customTitle: string) => {
    setTabs((prev) =>
      prev.map((tab) =>
        tab.id === tabId
          ? { ...tab, customTitle: customTitle || undefined }
          : tab
      )
    );
  }, []);

  const handleSplitActive = useCallback(
    async (direction: SplitDirection) => {
      const currentTab = tabs.find((t) => t.id === effectiveActiveTabId);
      const activeLeaf = currentTab
        ? findPaneById(currentTab.root, currentTab.activePaneId)
        : null;
      const liveCwd = await resolveLiveCwd(activeLeaf);
      setTabs((prev) =>
        prev.map((tab) => {
          if (tab.id !== effectiveActiveTabId) return tab;
          const leaf = findPaneById(tab.root, tab.activePaneId);
          const newLeaf = createLeafPane(leaf?.title || "Shell");
          if (liveCwd) newLeaf.cwd = liveCwd;
          return {
            ...tab,
            root: splitPaneInTree(tab.root, tab.activePaneId, direction, newLeaf),
            activePaneId: newLeaf.id,
          };
        })
      );
    },
    [tabs, effectiveActiveTabId, resolveLiveCwd]
  );

  const handleClosePane = useCallback((tabId: string, paneId: string) => {
    setTabs((prev) => {
      const targetTab = prev.find((t) => t.id === tabId);
      if (!targetTab) return prev;

      const nextRoot = removePaneFromTree(targetTab.root, paneId);
      if (!nextRoot) {
        if (prev.length <= 1) {
          getCurrentWindow().close().catch(() => {});
          return prev;
        }
        const idx = prev.findIndex((t) => t.id === tabId);
        const nextTabs = prev.filter((t) => t.id !== tabId);
        if (tabId === effectiveActiveTabId && nextTabs.length > 0) {
          setActiveTabId(nextTabs[Math.min(idx, nextTabs.length - 1)].id);
        }
        return nextTabs;
      }

      const activeStillExists = findPaneById(nextRoot, targetTab.activePaneId);
      const nextActivePaneId = activeStillExists
        ? targetTab.activePaneId
        : findFirstLeaf(nextRoot).id;

      return prev.map((t) =>
        t.id === tabId
          ? { ...t, root: nextRoot, activePaneId: nextActivePaneId }
          : t
      );
    });
  }, [effectiveActiveTabId]);

  const handleFocusPane = useCallback((tabId: string, paneId: string) => {
    setTabs((prev) =>
      prev.map((t) =>
        t.id === tabId && t.activePaneId !== paneId
          ? { ...t, activePaneId: paneId }
          : t
      )
    );
  }, []);

  const handleResizeSplit = useCallback(
    (tabId: string, splitId: string, ratio: number) => {
      setTabs((prev) =>
        prev.map((t) =>
          t.id === tabId ? { ...t, root: updateSplitRatio(t.root, splitId, ratio) } : t
        )
      );
    },
    []
  );

  const handlePaneMetaChange = useCallback(
    (
      tabId: string,
      paneId: string,
      patch: Partial<Pick<LeafPane, "sessionId" | "title" | "cwd">>
    ) => {
      setTabs((prev) =>
        prev.map((t) => {
          if (t.id !== tabId) return t;
          const nextRoot = updatePaneInTree(t.root, paneId, (p) => ({
            ...p,
            ...patch,
          }));
          const isActive = t.activePaneId === paneId;
          return {
            ...t,
            root: nextRoot,
            title: isActive && patch.title ? patch.title : t.title,
          };
        })
      );
    },
    []
  );

  const handleCycleThemeMode = useCallback(() => {
    const order: ThemeMode[] = ["dark", "light", "system"];
    const next = order[(order.indexOf(settings.mode) + 1) % order.length];
    updateSettings({ mode: next });
  }, [settings.mode, updateSettings]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.ctrlKey && e.shiftKey && !e.altKey) {
        const key = e.key.toLowerCase();
        if (key === "t") {
          e.preventDefault();
          handleCreateTab();
          return;
        }
        if (key === "d") {
          e.preventDefault();
          handleSplitActive("vertical");
          return;
        }
        if (key === "e") {
          e.preventDefault();
          handleSplitActive("horizontal");
          return;
        }
        if (key === "w") {
          e.preventDefault();
          const current = tabs.find((t) => t.id === effectiveActiveTabId);
          if (current) {
            handleClosePane(current.id, current.activePaneId);
          }
          return;
        }
        if (key === "z") {
          e.preventDefault();
          setZenMode((v) => !v);
          return;
        }
      }

      if (e.ctrlKey && !e.shiftKey && !e.altKey && e.key === ",") {
        e.preventDefault();
        setIsDrawerOpen((v) => !v);
        return;
      }

      if (e.ctrlKey && !e.shiftKey && !e.altKey && e.key >= "1" && e.key <= "9") {
        const index = Number(e.key) - 1;
        if (index < tabs.length) {
          e.preventDefault();
          setActiveTabId(tabs[index].id);
        }
        return;
      }

      if (e.ctrlKey && e.key === "Tab") {
        e.preventDefault();
        setTabs((currentTabs) => {
          if (currentTabs.length <= 1) return currentTabs;
          const idx = currentTabs.findIndex(
            (t) => t.id === effectiveActiveTabId
          );
          const step = e.shiftKey ? -1 : 1;
          const nextIdx =
            (idx + step + currentTabs.length) % currentTabs.length;
          setActiveTabId(currentTabs[nextIdx].id);
          return currentTabs;
        });
        return;
      }

      if (e.ctrlKey && e.altKey && (e.key === "ArrowRight" || e.key === "ArrowLeft")) {
        e.preventDefault();
        const current = tabs.find((t) => t.id === effectiveActiveTabId);
        if (!current) return;
        const step = e.key === "ArrowRight" ? 1 : -1;
        const neighbor = findNeighborPane(current.root, current.activePaneId, step);
        if (neighbor) {
          handleFocusPane(current.id, neighbor);
        }
      }
    };

    window.addEventListener("keydown", onKeyDown, true);
    return () => window.removeEventListener("keydown", onKeyDown, true);
  }, [
    tabs,
    effectiveActiveTabId,
    handleCreateTab,
    handleSplitActive,
    handleClosePane,
    handleFocusPane,
  ]);

  const hideHeader =
    zenMode || (settings.autoHideHeader && tabs.length <= 1 && !isDrawerOpen);

  return (
    <div
      className={`m3-window-shell ${settings.tilingMode ? "is-tiling" : ""} ${
        settings.dimInactivePanes ? "is-dim-inactive" : ""
      }`}
    >
      {!hideHeader && (
        <HeaderBar
          tabs={tabs}
          activeTabId={effectiveActiveTabId}
          themeMode={settings.mode}
          followWallpaper={settings.followWallpaper}
          tilingMode={settings.tilingMode}
          isDrawerOpen={isDrawerOpen}
          isSyncingWallpaper={isSyncingWallpaper}
          onSelectTab={setActiveTabId}
          onCreateTab={handleCreateTab}
          onCloseTab={handleCloseTab}
          onRenameTab={handleRenameTab}
          onSplitActive={handleSplitActive}
          onSyncWallpaper={() => syncFromWallpaper(undefined, true)}
          onCycleThemeMode={handleCycleThemeMode}
          onToggleDrawer={() => setIsDrawerOpen((v) => !v)}
        />
      )}

      <main className="m3-workspace">
        <div className="m3-terminal-stage">
          {tabs.map((tab) => {
            const isVisible = tab.id === effectiveActiveTabId;
            return (
              <div
                key={tab.id}
                className={`m3-tab-panel ${isVisible ? "is-visible" : ""}`}
                aria-hidden={!isVisible}
              >
                <SplitPaneView
                  node={tab.root}
                  activePaneId={tab.activePaneId}
                  isTabVisible={isVisible}
                  totalPanes={countLeaves(tab.root)}
                  xtermTheme={theme.xtermTheme}
                  fontSize={settings.fontSize}
                  fontFamily={settings.fontFamily}
                  bgOpacity={settings.bgOpacity}
                  cursorStyle={settings.cursorStyle}
                  cursorBlink={settings.cursorBlink}
                  copyOnSelect={settings.copyOnSelect}
                  onFocusPane={(paneId) => handleFocusPane(tab.id, paneId)}
                  onClosePane={(paneId) => handleClosePane(tab.id, paneId)}
                  onSplitPane={handleSplitActive}
                  onResizeSplit={(splitId, ratio) =>
                    handleResizeSplit(tab.id, splitId, ratio)
                  }
                  onPaneMetaChange={(paneId, patch) =>
                    handlePaneMetaChange(tab.id, paneId, patch)
                  }
                  onFontSizeStep={handleFontSizeStep}
                />
              </div>
            );
          })}
        </div>

        <ThemeDrawer
          isOpen={isDrawerOpen}
          settings={settings}
          theme={theme}
          wallpaper={wallpaper}
          wallpaperError={wallpaperError}
          isSyncingWallpaper={isSyncingWallpaper}
          onClose={() => setIsDrawerOpen(false)}
          onUpdateSettings={updateSettings}
          onSyncWallpaper={(path) => syncFromWallpaper(path, true)}
        />
      </main>
    </div>
  );
}

export default App;
