import React, { useEffect, useState } from "react";
import { getCurrentWindow } from "@tauri-apps/api/window";
import {
  Columns2,
  Copy,
  Maximize2,
  Minus,
  Monitor,
  Moon,
  Palette,
  Plus,
  RefreshCw,
  Rows2,
  Sun,
  Terminal as TerminalIcon,
  X,
} from "lucide-react";
import type { SplitDirection, TabItem, ThemeMode } from "../types";
import { countLeaves } from "../utils/paneTree";
import { useRipple } from "./Ripple";

interface HeaderBarProps {
  tabs: TabItem[];
  activeTabId: string;
  themeMode: ThemeMode;
  followWallpaper: boolean;
  tilingMode: boolean;
  isDrawerOpen: boolean;
  isSyncingWallpaper: boolean;
  onSelectTab: (tabId: string) => void;
  onCreateTab: () => void;
  onCloseTab: (tabId: string) => void;
  onRenameTab: (tabId: string, title: string) => void;
  onSplitActive: (direction: SplitDirection) => void;
  onSyncWallpaper: () => void;
  onCycleThemeMode: () => void;
  onToggleDrawer: () => void;
}

interface IconButtonProps {
  title: string;
  active?: boolean;
  className?: string;
  onClick: () => void;
  children: React.ReactNode;
}

function M3IconButton({
  title,
  active = false,
  className = "",
  onClick,
  children,
}: IconButtonProps) {
  const { onPointerDown, rippleElements } = useRipple();

  return (
    <button
      type="button"
      title={title}
      aria-label={title}
      className={`m3-icon-btn ${active ? "is-active" : ""} ${className}`}
      onPointerDown={onPointerDown}
      onClick={onClick}
    >
      {rippleElements}
      <span className="m3-state-layer" />
      <span className="m3-icon-btn-content">{children}</span>
    </button>
  );
}

interface TabPillProps {
  tab: TabItem;
  isActive: boolean;
  canClose: boolean;
  onSelect: () => void;
  onClose: () => void;
  onRename: (title: string) => void;
}

function TabPill({
  tab,
  isActive,
  canClose,
  onSelect,
  onClose,
  onRename,
}: TabPillProps) {
  const { onPointerDown, rippleElements } = useRipple();
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(tab.customTitle ?? tab.title);
  const paneCount = countLeaves(tab.root);
  const label = tab.customTitle || tab.title || "Shell";

  const commitRename = () => {
    setEditing(false);
    onRename(draft.trim());
  };

  return (
    <div
      role="tab"
      aria-selected={isActive}
      className={`m3-tab ${isActive ? "is-active" : ""}`}
      onPointerDown={(e) => {
        if ((e.target as HTMLElement).closest(".m3-tab-close")) return;
        onPointerDown(e);
      }}
      onClick={(e) => {
        if ((e.target as HTMLElement).closest(".m3-tab-close")) return;
        onSelect();
      }}
      onDoubleClick={() => {
        setDraft(label);
        setEditing(true);
      }}
    >
      {rippleElements}
      <span className="m3-state-layer" />
      <span className="m3-tab-icon">
        <TerminalIcon size={14} />
      </span>
      {editing ? (
        <input
          className="m3-tab-rename-input"
          value={draft}
          autoFocus
          onChange={(e) => setDraft(e.target.value)}
          onBlur={commitRename}
          onKeyDown={(e) => {
            if (e.key === "Enter") commitRename();
            if (e.key === "Escape") setEditing(false);
          }}
        />
      ) : (
        <span className="m3-tab-title" title={label}>
          {label}
        </span>
      )}
      {paneCount > 1 && (
        <span className="m3-tab-badge" title={`${paneCount} панели`}>
          {paneCount}
        </span>
      )}
      {canClose && (
        <button
          type="button"
          className="m3-tab-close"
          aria-label="Закрыть вкладку"
          onClick={(e) => {
            e.stopPropagation();
            onClose();
          }}
        >
          <X size={13} />
        </button>
      )}
    </div>
  );
}

export const HeaderBar = React.memo(function HeaderBar({
  tabs,
  activeTabId,
  themeMode,
  followWallpaper,
  tilingMode,
  isDrawerOpen,
  isSyncingWallpaper,
  onSelectTab,
  onCreateTab,
  onCloseTab,
  onRenameTab,
  onSplitActive,
  onSyncWallpaper,
  onCycleThemeMode,
  onToggleDrawer,
}: HeaderBarProps) {
  const [isMaximized, setIsMaximized] = useState(false);

  useEffect(() => {
    const win = getCurrentWindow();
    win.isMaximized().then(setIsMaximized).catch(() => { });
    const unlisten = win.onResized(() => {
      win.isMaximized().then(setIsMaximized).catch(() => { });
    });
    return () => {
      unlisten.then((fn) => fn()).catch(() => { });
    };
  }, []);

  const handleMinimize = () => {
    getCurrentWindow().minimize().catch(() => { });
  };

  const handleMaximize = () => {
    getCurrentWindow()
      .toggleMaximize()
      .then(() => getCurrentWindow().isMaximized().then(setIsMaximized))
      .catch(() => { });
  };

  const handleClose = () => {
    getCurrentWindow().close().catch(() => { });
  };

  const ThemeIcon =
    themeMode === "dark" ? Moon : themeMode === "light" ? Sun : Monitor;
  const themeLabel =
    themeMode === "dark"
      ? "Тема: Тёмная (нажмите для смены)"
      : themeMode === "light"
        ? "Тема: Светлая (нажмите для смены)"
        : "Тема: Системная (нажмите для смены)";

  return (
    <header className="m3-header" data-tauri-drag-region>
      <div className="m3-header-brand" data-tauri-drag-region>
        <span className="m3-brand-seed-dot" />
        <span className="m3-brand-name" data-tauri-drag-region>
          Levantica
        </span>
      </div>

      <div className="m3-tabs-strip" role="tablist" aria-label="Вкладки терминала">
        {tabs.map((tab) => (
          <TabPill
            key={tab.id}
            tab={tab}
            isActive={tab.id === activeTabId}
            canClose={tabs.length > 1}
            onSelect={() => onSelectTab(tab.id)}
            onClose={() => onCloseTab(tab.id)}
            onRename={(title) => onRenameTab(tab.id, title)}
          />
        ))}
        <M3IconButton title="Новая вкладка (Ctrl+Shift+T)" onClick={onCreateTab}>
          <Plus size={16} />
        </M3IconButton>
      </div>

      <div className="m3-header-drag-spacer" data-tauri-drag-region />

      <div className="m3-header-actions">
        <M3IconButton
          title="Разделить по вертикали (Ctrl+Shift+D)"
          onClick={() => onSplitActive("vertical")}
        >
          <Columns2 size={16} />
        </M3IconButton>
        <M3IconButton
          title="Разделить по горизонтали (Ctrl+Shift+E)"
          onClick={() => onSplitActive("horizontal")}
        >
          <Rows2 size={16} />
        </M3IconButton>

        <span className="m3-header-divider" />

        <M3IconButton
          title="Обновить цвета из обоев рабочего стола"
          active={followWallpaper}
          onClick={onSyncWallpaper}
        >
          <RefreshCw
            size={15}
            className={isSyncingWallpaper ? "m3-spin" : ""}
          />
        </M3IconButton>
        <M3IconButton title={themeLabel} onClick={onCycleThemeMode}>
          <ThemeIcon size={16} />
        </M3IconButton>
        <M3IconButton
          title="Material You студия (Ctrl+,)"
          active={isDrawerOpen}
          onClick={onToggleDrawer}
        >
          <Palette size={16} />
        </M3IconButton>

        {!tilingMode && (
          <>
            <span className="m3-header-divider" />

            <M3IconButton title="Свернуть" onClick={handleMinimize}>
              <Minus size={15} />
            </M3IconButton>
            <M3IconButton
              title={isMaximized ? "Восстановить" : "Развернуть"}
              onClick={handleMaximize}
            >
              {isMaximized ? <Copy size={13} /> : <Maximize2 size={14} />}
            </M3IconButton>
            <M3IconButton
              title="Закрыть окно"
              className="is-danger"
              onClick={handleClose}
            >
              <X size={15} />
            </M3IconButton>
          </>
        )}
      </div>
    </header>
  );
});

