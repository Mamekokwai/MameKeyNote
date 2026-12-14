import { useEffect, useState } from "react";
import { createRoot, type Root } from "react-dom/client";
import { MarkdownRenderChild, TFile, type App } from "obsidian";
import {
  parseCodeBlockContent,
  parseKeymapJson,
  type Keymap,
  type ParsedCodeBlock,
} from "@mamekeynote/core";
import { StackedKeymapView } from "@mamekeynote/ui";

interface ReferenceBlockViewProps {
  readonly app: App;
  readonly filePath: string;
  readonly filterLayer?: ParsedCodeBlock["layer"];
}

function ReferenceBlockView({
  app,
  filePath,
  filterLayer,
}: ReferenceBlockViewProps) {
  const [keymap, setKeymap] = useState<Keymap | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;

    async function loadFile() {
      const abstractFile = app.vault.getAbstractFileByPath(filePath);
      if (!(abstractFile instanceof TFile)) {
        if (!cancelled) {
          setKeymap(null);
          setError(`找不到引用的快捷键文件：${filePath}（请确认路径相对于仓库根目录且文件存在）`);
          setLoading(false);
        }
        return;
      }

      try {
        const raw = await app.vault.read(abstractFile);
        const parsed = parseKeymapJson(raw);
        if (!cancelled) {
          setKeymap(parsed);
          setError(null);
          setLoading(false);
        }
      } catch (err) {
        const detail = err instanceof Error ? err.message : String(err);
        if (!cancelled) {
          setKeymap(null);
          setError(`读取或解析「${filePath}」失败：${detail}`);
          setLoading(false);
        }
      }
    }

    void loadFile();

    const ref = app.vault.on("modify", (modified) => {
      if (modified instanceof TFile && modified.path === filePath) {
        void loadFile();
      }
    });

    return () => {
      cancelled = true;
      app.vault.offref(ref);
    };
  }, [app, filePath]);

  if (loading) {
    return (
      <div className="mkn-embed-root">
        <div className="mkn-embed-empty">正在加载 {filePath}...</div>
      </div>
    );
  }

  if (error || !keymap) {
    return (
      <div className="mkn-embed-root">
        <div className="mkn-embed-error" role="alert">
          <div className="mkn-embed-error-title">MameKeyNote 引用加载失败</div>
          <div>{error ?? "未知错误"}</div>
        </div>
      </div>
    );
  }

  return (
    <StackedKeymapView
      keymap={keymap}
      mode="reference"
      filterLayer={filterLayer}
    />
  );
}

export class MameHotkeyRenderChild extends MarkdownRenderChild {
  private root: Root | null = null;
  private readonly app: App;
  private readonly source: string;

  constructor(containerEl: HTMLElement, app: App, source: string) {
    super(containerEl);
    this.app = app;
    this.source = source;
  }

  override onload(): void {
    this.root = createRoot(this.containerEl);

    let parsed: ParsedCodeBlock;
    try {
      parsed = parseCodeBlockContent(this.source);
    } catch (error) {
      const detail = error instanceof Error ? error.message : String(error);
      this.root.render(
        <div className="mkn-embed-root">
          <div className="mkn-embed-error" role="alert">
            <div className="mkn-embed-error-title">mamehotkey 代码块解析失败</div>
            <div>{detail}</div>
          </div>
        </div>,
      );
      return;
    }

    if (parsed.kind === "inline") {
      this.root.render(
        <StackedKeymapView
          keymap={parsed.keymap}
          mode="inline"
          filterLayer={parsed.layer}
        />,
      );
      return;
    }

    this.root.render(
      <ReferenceBlockView
        app={this.app}
        filePath={parsed.file}
        filterLayer={parsed.layer}
      />,
    );
  }

  override onunload(): void {
    if (this.root) {
      this.root.unmount();
      this.root = null;
    }
  }
}
