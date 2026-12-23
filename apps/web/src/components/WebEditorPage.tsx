import { useEffect, useMemo, useRef, useState, type ChangeEvent } from "react";
import { ArrowLeft, Globe, Keyboard, Upload } from "lucide-react";
import {
  parseKeymapJson,
  serializeKeymap,
  type ResolvedLocale,
  type Storage,
} from "@mamekeynote/core";
import { AppShell, pickText, QuietBadge, QuietButton } from "@mamekeynote/ui";
import {
  deleteWebCustomLayout,
  loadWebCustomLayouts,
  saveWebCustomLayout,
  triggerBrowserDownload,
  WebMemoryStorage,
} from "../storage/webStorage.js";

export interface WebEditorPageProps {
  resolvedLocale: ResolvedLocale;
  onBackHome: () => void;
  onToggleLocale: () => void;
}

interface ImportNoticeState {
  readonly tone: "info" | "error";
  readonly text: string;
}

export function WebEditorPage({
  resolvedLocale,
  onBackHome,
  onToggleLocale,
}: WebEditorPageProps) {
  const [editorRevision, setEditorRevision] = useState(0);
  const [importNotice, setImportNotice] = useState<ImportNoticeState | null>(null);
  const [sessionDirty, setSessionDirty] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // 保持单一内存工作区实例，切换中英文时保留用户已编辑与已导入的快捷键数据
  const [baseStorage] = useState(() => new WebMemoryStorage(resolvedLocale));
  const storage = useMemo<Storage>(
    () => ({
      list: () => baseStorage.list(),
      load: (name) => baseStorage.load(name),
      save: async (name, data) => {
        await baseStorage.save(name, data);
        setSessionDirty(true);
      },
      forceSave: async (name, data) => {
        await baseStorage.forceSave(name, data);
        setSessionDirty(true);
      },
      rename: async (oldName, newName, data) => {
        await baseStorage.rename(oldName, newName, data);
        setSessionDirty(true);
      },
      remove: async (name) => {
        await baseStorage.remove(name);
        setSessionDirty(true);
      },
    }),
    [baseStorage],
  );

  useEffect(() => {
    if (!sessionDirty) return;
    const onBeforeUnload = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = "";
    };
    window.addEventListener("beforeunload", onBeforeUnload);
    return () => window.removeEventListener("beforeunload", onBeforeUnload);
  }, [sessionDirty]);

  const t = (zh: string, en: string) => pickText(resolvedLocale, zh, en);

  const handleImportJson = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = parseKeymapJson(text);
      const stem =
        file.name.replace(/\.(?:json|mamekey)$/i, "").trim() || parsed.app;
      await storage.save(stem, parsed);
      setImportNotice({
        tone: "info",
        text:
          resolvedLocale === "en"
            ? `Imported "${stem}" into browser workspace.`
            : `已导入「${stem}」到在线编辑器。`,
      });
      setEditorRevision((r) => r + 1);
    } catch (error) {
      const detail = error instanceof Error ? error.message : String(error);
      setImportNotice({
        tone: "error",
        text:
          resolvedLocale === "en"
            ? `Import failed: ${detail}`
            : `导入 JSON 失败：${detail}`,
      });
    }
  };

  return (
    <AppShell
      key={editorRevision}
      storage={storage}
      loadCustomLayouts={loadWebCustomLayouts}
      saveCustomLayout={saveWebCustomLayout}
      deleteCustomLayout={deleteWebCustomLayout}
      exportKeymapToFile={async (fileName, keymap) =>
        triggerBrowserDownload(
          `${fileName}.json`,
          serializeKeymap(keymap),
          "application/json;charset=utf-8",
        )
      }
      exportPngToFile={async (fileStem, pngBytes) => {
        const copy = new Uint8Array(pngBytes.byteLength);
        copy.set(pngBytes);
        return triggerBrowserDownload(`${fileStem}.png`, copy, "image/png");
      }}
      exportSvgToFile={async (fileStem, svgText) =>
        triggerBrowserDownload(
          `${fileStem}.svg`,
          svgText,
          "image/svg+xml;charset=utf-8",
        )
      }
      titleBar={
        <div
          className="flex h-10 shrink-0 items-center justify-between gap-3 border-b px-3"
          style={{
            borderColor: "var(--qp-border-subtle)",
            backgroundColor: "var(--qp-bg-panel)",
          }}
        >
          <div className="flex min-w-0 items-center gap-2">
            <QuietButton
              size="sm"
              variant="ghost"
              icon={<ArrowLeft size={13} />}
              onClick={onBackHome}
            >
              {t("返回官网", "Back to Home")}
            </QuietButton>
            <span className="hidden items-center gap-1.5 text-xs font-semibold sm:inline-flex">
              <Keyboard size={14} aria-hidden="true" />
              <span>MameKeyNote Web</span>
            </span>
            <QuietBadge tone="neutral">
              {t("临时会话（刷新重置默认）", "Session Demo (Resets on Reload)")}
            </QuietBadge>
            {importNotice ? (
              <span
                role={importNotice.tone === "error" ? "alert" : "status"}
                className="qp-caption truncate"
                style={
                  importNotice.tone === "error"
                    ? { color: "var(--qp-status-danger)" }
                    : { color: "var(--qp-status-ready)" }
                }
              >
                {importNotice.text}
              </span>
            ) : null}
          </div>

          <div className="flex shrink-0 items-center gap-1.5">
            <input
              ref={fileInputRef}
              type="file"
              accept=".json,.mamekey,application/json"
              className="hidden"
              onChange={(e) => void handleImportJson(e)}
            />
            <QuietButton
              size="sm"
              variant="secondary"
              icon={<Upload size={13} />}
              onClick={() => fileInputRef.current?.click()}
            >
              {t("导入 JSON", "Import JSON")}
            </QuietButton>
            <QuietButton
              size="sm"
              variant="ghost"
              icon={<Globe size={13} />}
              onClick={() => {
                onToggleLocale();
                setEditorRevision((r) => r + 1);
              }}
            >
              {resolvedLocale === "zh" ? "EN" : "中文"}
            </QuietButton>
          </div>
        </div>
      }
    />
  );
}
