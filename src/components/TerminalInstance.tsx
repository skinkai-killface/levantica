import React, { useCallback, useEffect, useRef, useState } from "react";
import { Channel, invoke } from "@tauri-apps/api/core";
import { CanvasAddon } from "@xterm/addon-canvas";
import { FitAddon } from "@xterm/addon-fit";
import { SearchAddon } from "@xterm/addon-search";
import { WebLinksAddon } from "@xterm/addon-web-links";
import { WebglAddon } from "@xterm/addon-webgl";
import { Terminal, type ITheme } from "@xterm/xterm";
import {
  ChevronDown,
  ChevronUp,
  Clipboard,
  Copy,
  Columns2,
  Rows2,
  Search,
  Trash2,
  X,
} from "lucide-react";
import type { CursorStyle, LeafPane, SpawnResult, SplitDirection } from "../types";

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
  cursorStyle: CursorStyle;
  cursorBlink: boolean;
  copyOnSelect: boolean;
  onFocusPane: (paneId: string) => void;
  onClosePane: (paneId: string) => void;
  onSplitPane: (direction: SplitDirection) => void;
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
  cursorStyle,
  cursorBlink,
  copyOnSelect,
  onFocusPane,
  onClosePane,
  onSplitPane,
  onPaneMetaChange,
  onFontSizeStep,
}: TerminalInstanceProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const terminalRef = useRef<Terminal | null>(null);
  const fitAddonRef = useRef<FitAddon | null>(null);
  const searchAddonRef = useRef<SearchAddon | null>(null);
  const searchInputRef = useRef<HTMLInputElement | null>(null);
  const webglAddonRef = useRef<WebglAddon | null>(null);
  const canvasAddonRef = useRef<CanvasAddon | null>(null);
  const sessionIdRef = useRef<number | null>(null);
  const lastPtySizeRef = useRef<{ cols: number; rows: number } | null>(null);
  const copyOnSelectRef = useRef(copyOnSelect);
  copyOnSelectRef.current = copyOnSelect;

  const [isSearchOpen, setIsSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [searchCaseSensitive, setSearchCaseSensitive] = useState(false);
  const [searchRegex, setSearchRegex] = useState(false);
  const [searchMatchFound, setSearchMatchFound] = useState<boolean | null>(null);
  const [contextMenu, setContextMenu] = useState<{ x: number; y: number } | null>(
    null
  );

  const callbacksRef = useRef({
    onFocusPane,
    onClosePane,
    onSplitPane,
    onPaneMetaChange,
    onFontSizeStep,
  });
  callbacksRef.current = {
    onFocusPane,
    onClosePane,
    onSplitPane,
    onPaneMetaChange,
    onFontSizeStep,
  };

  const pasteFromClipboard = useCallback(() => {
    navigator.clipboard
      .readText()
      .then((text) => {
        if (text && sessionIdRef.current !== null) {
          terminalRef.current?.paste(text);
        }
      })
      .catch(() => {});
  }, []);

  const copySelectionToClipboard = useCallback(() => {
    const selection = terminalRef.current?.getSelection();
    if (selection) {
      navigator.clipboard.writeText(selection).catch(() => {});
    }
  }, []);

  const openSearchBar = useCallback(() => {
    setIsSearchOpen(true);
    requestAnimationFrame(() => {
      searchInputRef.current?.focus();
      searchInputRef.current?.select();
    });
  }, []);

  const closeSearchBar = useCallback(() => {
    setIsSearchOpen(false);
    setSearchMatchFound(null);
    searchAddonRef.current?.clearDecorations();
    terminalRef.current?.focus();
  }, []);

  const runSearch = useCallback(
    (direction: "next" | "prev", queryOverride?: string) => {
      const q = queryOverride ?? searchQuery;
      const addon = searchAddonRef.current;
      if (!addon || !q) {
        addon?.clearDecorations();
        setSearchMatchFound(null);
        return;
      }
      const opts = {
        caseSensitive: searchCaseSensitive,
        regex: searchRegex,
        incremental: direction === "next",
      };
      const found =
        direction === "next"
          ? addon.findNext(q, opts)
          : addon.findPrevious(q, opts);
      setSearchMatchFound(found);
    },
    [searchQuery, searchCaseSensitive, searchRegex]
  );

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
      cursorBlink,
      cursorStyle,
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
    const searchAddon = new SearchAddon();
    term.loadAddon(fitAddon);
    term.loadAddon(webLinksAddon);
    term.loadAddon(searchAddon);
    term.open(container);

    terminalRef.current = term;
    fitAddonRef.current = fitAddon;
    searchAddonRef.current = searchAddon;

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
        if (key === "f") {
          openSearchBar();
          return false;
        }
        if (["t", "d", "e", "w"].includes(key)) {
          return false;
        }
      }

      if (ev.ctrlKey && !ev.shiftKey && !ev.altKey) {
        if (ev.key >= "1" && ev.key <= "9") {
          return false;
        }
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

    const selectionDisposable = term.onSelectionChange(() => {
      if (!copyOnSelectRef.current) return;
      const selection = term.getSelection();
      if (selection) {
        navigator.clipboard.writeText(selection).catch(() => {});
      }
    });

    const handleMiddleMouseDown = (e: MouseEvent) => {
      if (e.button === 1) {
        e.preventDefault();
      }
    };
    const handleMiddleAuxClick = (e: MouseEvent) => {
      if (e.button === 1) {
        e.preventDefault();
        pasteFromClipboard();
      }
    };
    container.addEventListener("mousedown", handleMiddleMouseDown);
    container.addEventListener("auxclick", handleMiddleAuxClick);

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
      selectionDisposable.dispose();
      container.removeEventListener("mousedown", handleMiddleMouseDown);
      container.removeEventListener("auxclick", handleMiddleAuxClick);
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
      searchAddonRef.current = null;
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
    const term = terminalRef.current;
    if (!term) return;
    term.options.cursorStyle = cursorStyle;
    term.options.cursorBlink = cursorBlink;
  }, [cursorStyle, cursorBlink]);

  useEffect(() => {
    if (!contextMenu) return;
    const close = () => setContextMenu(null);
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") close();
    };
    window.addEventListener("mousedown", close);
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("mousedown", close);
      window.removeEventListener("keydown", onKey);
    };
  }, [contextMenu]);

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
        if (!isSearchOpen) {
          terminalRef.current?.focus();
        }
      }}
      onContextMenu={(e) => {
        e.preventDefault();
        onFocusPane(pane.id);
        const menuWidth = 210;
        const menuHeight = 230;
        const x = Math.min(e.clientX, window.innerWidth - menuWidth - 8);
        const y = Math.min(e.clientY, window.innerHeight - menuHeight - 8);
        setContextMenu({ x: Math.max(8, x), y: Math.max(8, y) });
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

      {isSearchOpen && (
        <div
          className="m3-search-bar"
          onMouseDown={(e) => e.stopPropagation()}
        >
          <Search size={14} className="m3-search-icon" />
          <input
            ref={searchInputRef}
            type="text"
            className="m3-search-input"
            placeholder="Поиск в терминале..."
            value={searchQuery}
            onChange={(e) => {
              const val = e.target.value;
              setSearchQuery(val);
              runSearch("next", val);
            }}
            onKeyDown={(e) => {
              if (e.key === "Escape") {
                e.preventDefault();
                closeSearchBar();
              } else if (e.key === "Enter") {
                e.preventDefault();
                runSearch(e.shiftKey ? "prev" : "next");
              }
            }}
          />
          {searchQuery && searchMatchFound === false && (
            <span className="m3-search-miss">0</span>
          )}
          <button
            type="button"
            className={`m3-search-toggle ${searchCaseSensitive ? "is-active" : ""}`}
            title="Учитывать регистр"
            onClick={() => setSearchCaseSensitive((v) => !v)}
          >
            Aa
          </button>
          <button
            type="button"
            className={`m3-search-toggle ${searchRegex ? "is-active" : ""}`}
            title="Регулярное выражение"
            onClick={() => setSearchRegex((v) => !v)}
          >
            .*
          </button>
          <button
            type="button"
            className="m3-search-nav-btn"
            title="Предыдущее (Shift+Enter)"
            onClick={() => runSearch("prev")}
          >
            <ChevronUp size={14} />
          </button>
          <button
            type="button"
            className="m3-search-nav-btn"
            title="Следующее (Enter)"
            onClick={() => runSearch("next")}
          >
            <ChevronDown size={14} />
          </button>
          <button
            type="button"
            className="m3-search-nav-btn"
            title="Закрыть (Esc)"
            onClick={closeSearchBar}
          >
            <X size={14} />
          </button>
        </div>
      )}

      <div className="m3-xterm-host" ref={containerRef} />

      {contextMenu && (
        <div
          className="m3-context-menu"
          style={{ left: contextMenu.x, top: contextMenu.y }}
          onMouseDown={(e) => e.stopPropagation()}
        >
          <button
            type="button"
            className="m3-context-item"
            disabled={!terminalRef.current?.hasSelection()}
            onClick={() => {
              copySelectionToClipboard();
              setContextMenu(null);
              terminalRef.current?.focus();
            }}
          >
            <Copy size={14} />
            <span>Копировать</span>
            <kbd>Ctrl+Shift+C</kbd>
          </button>
          <button
            type="button"
            className="m3-context-item"
            onClick={() => {
              pasteFromClipboard();
              setContextMenu(null);
              terminalRef.current?.focus();
            }}
          >
            <Clipboard size={14} />
            <span>Вставить</span>
            <kbd>Ctrl+Shift+V</kbd>
          </button>
          <div className="m3-context-divider" />
          <button
            type="button"
            className="m3-context-item"
            onClick={() => {
              setContextMenu(null);
              openSearchBar();
            }}
          >
            <Search size={14} />
            <span>Поиск</span>
            <kbd>Ctrl+Shift+F</kbd>
          </button>
          <button
            type="button"
            className="m3-context-item"
            onClick={() => {
              terminalRef.current?.clear();
              setContextMenu(null);
              terminalRef.current?.focus();
            }}
          >
            <Trash2 size={14} />
            <span>Очистить буфер</span>
          </button>
          <div className="m3-context-divider" />
          <button
            type="button"
            className="m3-context-item"
            onClick={() => {
              setContextMenu(null);
              callbacksRef.current.onSplitPane("vertical");
            }}
          >
            <Columns2 size={14} />
            <span>Разделить по вертикали</span>
            <kbd>Ctrl+Shift+D</kbd>
          </button>
          <button
            type="button"
            className="m3-context-item"
            onClick={() => {
              setContextMenu(null);
              callbacksRef.current.onSplitPane("horizontal");
            }}
          >
            <Rows2 size={14} />
            <span>Разделить по горизонтали</span>
            <kbd>Ctrl+Shift+E</kbd>
          </button>
        </div>
      )}
    </div>
  );
});
