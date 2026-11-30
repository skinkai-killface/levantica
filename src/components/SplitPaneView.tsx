import React, { useRef } from "react";
import type { ITheme } from "@xterm/xterm";
import type { LeafPane, PaneNode } from "../types";
import { TerminalInstance } from "./TerminalInstance";

interface SplitPaneViewProps {
  node: PaneNode;
  activePaneId: string;
  isTabVisible: boolean;
  totalPanes: number;
  xtermTheme: ITheme;
  fontSize: number;
  fontFamily: string;
  bgOpacity: number;
  onFocusPane: (paneId: string) => void;
  onClosePane: (paneId: string) => void;
  onResizeSplit: (splitId: string, ratio: number) => void;
  onPaneMetaChange: (
    paneId: string,
    patch: Partial<Pick<LeafPane, "sessionId" | "title" | "cwd">>
  ) => void;
  onFontSizeStep: (delta: number) => void;
}

export function SplitPaneView({
  node,
  activePaneId,
  isTabVisible,
  totalPanes,
  xtermTheme,
  fontSize,
  fontFamily,
  bgOpacity,
  onFocusPane,
  onClosePane,
  onResizeSplit,
  onPaneMetaChange,
  onFontSizeStep,
}: SplitPaneViewProps) {
  const splitContainerRef = useRef<HTMLDivElement | null>(null);

  if (node.type === "leaf") {
    return (
      <TerminalInstance
        pane={node}
        isActivePane={node.id === activePaneId}
        isTabVisible={isTabVisible}
        totalPanes={totalPanes}
        xtermTheme={xtermTheme}
        fontSize={fontSize}
        fontFamily={fontFamily}
        bgOpacity={bgOpacity}
        onFocusPane={onFocusPane}
        onClosePane={onClosePane}
        onPaneMetaChange={onPaneMetaChange}
        onFontSizeStep={onFontSizeStep}
      />
    );
  }

  const isVertical = node.direction === "vertical";

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.preventDefault();
    const divider = e.currentTarget;
    const container = splitContainerRef.current;
    if (!container) return;

    divider.setPointerCapture(e.pointerId);
    divider.classList.add("is-dragging");

    let rafId: number | null = null;
    let pendingRatio = node.ratio;

    const onMove = (moveEvent: PointerEvent) => {
      const rect = container.getBoundingClientRect();
      pendingRatio = isVertical
        ? (moveEvent.clientX - rect.left) / rect.width
        : (moveEvent.clientY - rect.top) / rect.height;

      if (rafId === null) {
        rafId = requestAnimationFrame(() => {
          rafId = null;
          onResizeSplit(node.id, pendingRatio);
        });
      }
    };

    const onUp = () => {
      if (rafId !== null) {
        cancelAnimationFrame(rafId);
        rafId = null;
        onResizeSplit(node.id, pendingRatio);
      }
      divider.classList.remove("is-dragging");
      divider.removeEventListener("pointermove", onMove);
      divider.removeEventListener("pointerup", onUp);
      divider.removeEventListener("pointercancel", onUp);
    };

    divider.addEventListener("pointermove", onMove);
    divider.addEventListener("pointerup", onUp);
    divider.addEventListener("pointercancel", onUp);
  };

  return (
    <div
      ref={splitContainerRef}
      className={`m3-split-container ${isVertical ? "is-vertical" : "is-horizontal"}`}
    >
      <div
        className="m3-split-branch"
        style={{
          flexBasis: `calc(${(node.ratio * 100).toFixed(2)}% - 4px)`,
          flexGrow: 0,
          flexShrink: 0,
        }}
      >
        <SplitPaneView
          node={node.first}
          activePaneId={activePaneId}
          isTabVisible={isTabVisible}
          totalPanes={totalPanes}
          xtermTheme={xtermTheme}
          fontSize={fontSize}
          fontFamily={fontFamily}
          bgOpacity={bgOpacity}
          onFocusPane={onFocusPane}
          onClosePane={onClosePane}
          onResizeSplit={onResizeSplit}
          onPaneMetaChange={onPaneMetaChange}
          onFontSizeStep={onFontSizeStep}
        />
      </div>

      <div
        className={`m3-split-divider ${isVertical ? "is-vertical" : "is-horizontal"}`}
        onPointerDown={handlePointerDown}
        role="separator"
        aria-orientation={isVertical ? "vertical" : "horizontal"}
      >
        <span className="m3-split-handle" />
      </div>

      <div className="m3-split-branch is-second">
        <SplitPaneView
          node={node.second}
          activePaneId={activePaneId}
          isTabVisible={isTabVisible}
          totalPanes={totalPanes}
          xtermTheme={xtermTheme}
          fontSize={fontSize}
          fontFamily={fontFamily}
          bgOpacity={bgOpacity}
          onFocusPane={onFocusPane}
          onClosePane={onClosePane}
          onResizeSplit={onResizeSplit}
          onPaneMetaChange={onPaneMetaChange}
          onFontSizeStep={onFontSizeStep}
        />
      </div>
    </div>
  );
}

