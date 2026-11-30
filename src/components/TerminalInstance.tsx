import React, { useEffect, useRef } from "react";
import { Channel, invoke } from "@tauri-apps/api/core";
import { CanvasAddon } from "@xterm/addon-canvas";
import { FitAddon } from "@xterm/addon-fit";
import { WebLinksAddon } from "@xterm/addon-web-links";
import { WebglAddon } from "@xterm/addon-webgl";
import { Terminal, type ITheme } from "@xterm/xterm";
import { X } from "lucide-react";
import type { LeafPane, SpawnResult } from "../types";

type PtyChannelEvent =
  | { event: "output"; data: string }
  | { event: "exit" };

interface TerminalInstanceProps {
  pane: LeafPane;
  isActivePane: boolean;
  isTabVisible: boolean;
  totalPanes: number;
  xtermTheme: ITheme;
  fontSize: number;
  fontFamily: string;
  bgOpacity: number;
  onFocusPane: (paneId: string) => void;
  onClosePane: (paneId: string) => void;
  onPaneMetaChange: (
    paneId: string,
    patch: Partial<Pick<LeafPane, "sessionId" | "title" | "cwd">>
  ) => void;
  onFontSizeStep: (delta: number) => void;
}

function buildEffectiveXtermTheme(theme: ITheme, bgOpacity: number): ITheme {
  if (bgOpacity < 0.99) {
    return {
      ...theme,
      background: "rgba(0, 0, 0, 0)",
    };
  }
  return theme;
}

export const TerminalInstance = React.memo(function TerminalInstance({
  pane,
  isActivePane,
  isTabVisible,
  totalPanes,
  xtermTheme,
  fontSize,
  fontFamily,
  bgOpacity,
  onFocusPane,
  onClosePane,
  onPaneMetaChange,
  onFontSizeStep,
}: TerminalInstanceProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const terminalRef = useRef<Terminal | null>(null);
  const fitAddonRef = useRef<FitAddon | null>(null);
  const webglAddonRef = useRef<WebglAddon | null>(null);
  const canvasAddonRef = useRef<CanvasAddon | null>(null);
  const sessionIdRef = useRef<number | null>(null);
  const lastPtySizeRef = useRef<{ cols: number; rows: number } | null>(null);

  const callbacksRef = useRef({
    onFocusPane,
    onClosePane,
    onPaneMetaChange,
    onFontSizeStep,
  });
  callbacksRef.current = {
    onFocusPane,
    onClosePane,
    onPaneMetaChange,
    onFontSizeStep,
  };

  const attachCanvas = (term: Terminal) => {
    if (canvasAddonRef.current) return;
    try {
      const canvas = new CanvasAddon();
      term.loadAddon(canvas);
      canvasAddonRef.current = canvas;
    } catch {
      // Fallback to DOM renderer
    }
  };

  const syncRenderer = (term: Terminal, opacity: number) => {
    if (opacity >= 0.99) {
      if (canvasAddonRef.current) {
        canvasAddonRef.current.dispose();
        canvasAddonRef.current = null;
      }
      if (!webglAddonRef.current) {
        try {
          const webgl = new WebglAddon();
          webgl.onContextLoss(() => {
            webgl.dispose();
            if (webglAddonRef.current === webgl) {
              webglAddonRef.current = null;
            }
            attachCanvas(term);
          });
          term.loadAddon(webgl);
          webglAddonRef.current = webgl;
        } catch {
          attachCanvas(term);
        }
      }
    } else {
      if (webglAddonRef.current) {
        webglAddonRef.current.dispose();
        webglAddonRef.current = null;
      }
      attachCanvas(term);
    }
  };

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    let disposed = false;
    let fitRafId: number | null = null;

    const term = new Terminal({
      allowProposedApi: true,
      allowTransparency: true,
      cursorBlink: true,
      cursorStyle: "bar",
      cursorWidth: 2,
      fontSize,
      fontFamily,
      lineHeight: 1.24,
      scrollback: 10000,
      macOptionIsMeta: true,
      theme: buildEffectiveXtermTheme(xtermTheme, bgOpacity),
    });

    const fitAddon = new FitAddon();
    const webLinksAddon = new WebLinksAddon();
    term.loadAddon(fitAddon);
    term.loadAddon(webLinksAddon);
    term.open(container);

    terminalRef.current = term;
    fitAddonRef.current = fitAddon;

    const sendResizeIfChanged = (sid: number, cols: number, rows: number) => {
      const prev = lastPtySizeRef.current;
      if (prev && prev.cols === cols && prev.rows === rows) return;
      lastPtySizeRef.current = { cols, rows };
      invoke("pty_resize", { sessionId: sid, cols, rows }).catch(() => {});
    };

    const safeFit = () => {
      if (disposed) return;
      if (container.clientWidth <= 16 || container.clientHeight <= 16) return;
      try {
        fitAddon.fit();
      } catch {
        // Ignore fit before renderer dimensions are ready
      }
    };

    requestAnimationFrame(() => {
      if (disposed) return;
      syncRenderer(term, bgOpacity);
      safeFit();
    });

    term.attachCustomKeyEventHandler((ev) => {
      if (ev.type !== "keydown") return true;

      if (ev.ctrlKey && ev.shiftKey) {
        const key = ev.key.toLowerCase();
        if (key === "c") {
          const selection = term.getSelection();
          if (selection) {
            navigator.clipboard.writeText(selection).catch(() => {});
          }
          return false;
        }
        if (key === "v") {
          navigator.clipboard
            .readText()
            .then((text) => {
              if (text && sessionIdRef.current !== null) {
                term.paste(text);
              }
            })
            .catch(() => {});
          return false;
        }
        if (["t", "d", "e", "w"].includes(key)) {
          return false;
        }
      }

      if (ev.ctrlKey && !ev.shiftKey && !ev.altKey) {
        if (ev.key === "=" || ev.key === "+") {
          callbacksRef.current.onFontSizeStep(1);
          return false;
        }
        if (ev.key === "-") {
          callbacksRef.current.onFontSizeStep(-1);
          return false;
        }
        if (ev.key === "0") {
          callbacksRef.current.onFontSizeStep(0);
          return false;
        }
        if (ev.key === ",") {
          return false;
        }
      }

      return true;
    });

    const dataDisposable = term.onData((data) => {
      const sid = sessionIdRef.current;
      if (sid !== null) {
        invoke("pty_write", { sessionId: sid, data }).catch(() => {});
      }
    });

    const titleDisposable = term.onTitleChange((title) => {
      if (title.trim()) {
        callbacksRef.current.onPaneMetaChange(pane.id, { title: title.trim() });
      }
    });

    const resizeDisposable = term.onResize(({ cols, rows }) => {
      const sid = sessionIdRef.current;
      if (sid !== null) {
        sendResizeIfChanged(sid, cols, rows);
      }
    });

    const spawnPty = async () => {
      const onEvent = new Channel<PtyChannelEvent>((message) => {
        if (disposed) return;
        if (message.event === "output") {
          term.write(message.data);
        } else if (message.event === "exit") {
          sessionIdRef.current = null;
          callbacksRef.current.onClosePane(pane.id);
        }
      });

      const cols = Math.max(term.cols || 80, 10);
      const rows = Math.max(term.rows || 24, 4);

      try {
        const res = await invoke<SpawnResult>("pty_spawn", {
          cols,
          rows,
          cwd: pane.cwd ?? null,
          shell: null,
          onEvent,
        });

        if (disposed) {
          invoke("pty_kill", { sessionId: res.sessionId }).catch(() => {});
          return;
        }

        sessionIdRef.current = res.sessionId;
        lastPtySizeRef.current = { cols, rows };
        const shellName = res.shell.split("/").pop() || "shell";
        callbacksRef.current.onPaneMetaChange(pane.id, {
          sessionId: res.sessionId,
          title: shellName,
          cwd: res.cwd,
        });

        requestAnimationFrame(() => {
          if (!disposed) {
            safeFit();
            sendResizeIfChanged(res.sessionId, term.cols, term.rows);
          }
        });
      } catch (err) {
        term.writeln(
          `\r\n\x1b[31m[Levantica] Ошибка запуска PTY: ${String(err)}\x1b[0m`
        );
      }
    };

    spawnPty();

    const observer = new ResizeObserver(() => {
      if (disposed || fitRafId !== null) return;
      fitRafId = requestAnimationFrame(() => {
        fitRafId = null;
        safeFit();
      });
    });
    observer.observe(container);

    return () => {
      disposed = true;
      if (fitRafId !== null) cancelAnimationFrame(fitRafId);
      observer.disconnect();
      dataDisposable.dispose();
      titleDisposable.dispose();
      resizeDisposable.dispose();
      if (sessionIdRef.current !== null) {
        invoke("pty_kill", { sessionId: sessionIdRef.current }).catch(() => {});
        sessionIdRef.current = null;
      }
      if (webglAddonRef.current) {
        webglAddonRef.current.dispose();
        webglAddonRef.current = null;
      }
      if (canvasAddonRef.current) {
        canvasAddonRef.current.dispose();
        canvasAddonRef.current = null;
      }
      term.dispose();
      terminalRef.current = null;
      fitAddonRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pane.id]);

  useEffect(() => {
    const term = terminalRef.current;
    if (!term) return;

    syncRenderer(term, bgOpacity);
    term.options.theme = buildEffectiveXtermTheme(xtermTheme, bgOpacity);
  }, [xtermTheme, bgOpacity]);

  useEffect(() => {
    const term = terminalRef.current;
    const fitAddon = fitAddonRef.current;
    if (!term) return;
    term.options.fontSize = fontSize;
    term.options.fontFamily = fontFamily;
    requestAnimationFrame(() => {
      try {
        fitAddon?.fit();
      } catch {
        // ignore
      }
    });
  }, [fontSize, fontFamily]);

  useEffect(() => {
    if (isTabVisible) {
      requestAnimationFrame(() => {
        try {
          fitAddonRef.current?.fit();
        } catch {
          // ignore
        }
        if (isActivePane) {
          terminalRef.current?.focus();
        }
      });
    }
  }, [isActivePane, isTabVisible]);

  return (
    <div
      className={`m3-pane-surface ${isActivePane ? "is-focused" : ""} ${
        totalPanes > 1 ? "is-split" : ""
      }`}
      onMouseDown={() => {
        onFocusPane(pane.id);
        terminalRef.current?.focus();
      }}
    >
      {totalPanes > 1 && (
        <div className="m3-pane-mini-bar">
          <span className="m3-pane-mini-dot" />
          <span className="m3-pane-mini-title">{pane.title}</span>
          <button
            type="button"
            className="m3-pane-mini-close"
            title="Закрыть панель (Ctrl+Shift+W)"
            onClick={(e) => {
              e.stopPropagation();
              onClosePane(pane.id);
            }}
          >
            <X size={12} />
          </button>
        </div>
      )}
      <div className="m3-xterm-host" ref={containerRef} />
    </div>
  );
});
