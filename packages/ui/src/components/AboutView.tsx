import { Keyboard, Layers, ShieldCheck } from "lucide-react";
import { QuietBadge, QuietSubpanel } from "../shared/index.js";

export function AboutView() {
  return (
    <div className="flex flex-col gap-4">
      <header className="qp-panel flex flex-wrap items-center justify-between gap-3 px-4 py-3">
        <div className="flex items-center gap-2.5">
          <h1 className="qp-page-title m-0">关于 MameKeyNote</h1>
          <QuietBadge tone="ready">v0.1.0</QuietBadge>
        </div>
        <span className="qp-caption">本地优先 · 零数据库 · 可复用架构</span>
      </header>

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
        <QuietSubpanel title="产品定位与架构边界">
          <div className="flex flex-col gap-3 text-xs leading-relaxed">
            <div className="qp-subpanel-inset flex items-start gap-2.5">
              <Keyboard
                size={16}
                className="mt-0.5 shrink-0"
                style={{ color: "var(--qp-accent-default)" }}
              />
              <div className="min-w-0">
                <div className="font-semibold">可视化 ANSI-87 键盘记录</div>
                <p className="qp-caption mt-0.5 mb-0">
                  按软件独立保存为标准 JSON 文件，支持修饰键分层、跨层搜索与一键跳转定位。
                </p>
              </div>
            </div>

            <div className="qp-subpanel-inset flex items-start gap-2.5">
              <Layers
                size={16}
                className="mt-0.5 shrink-0"
                style={{ color: "var(--qp-accent-default)" }}
              />
              <div className="min-w-0">
                <div className="font-semibold">为 Obsidian 插件预留分层</div>
                <p className="qp-caption mt-0.5 mb-0">
                  核心逻辑（packages/core）零 DOM 依赖，界面层（packages/ui）零 Tauri 依赖且关闭 Tailwind preflight。
                </p>
              </div>
            </div>

            <div className="qp-subpanel-inset flex items-start gap-2.5">
              <ShieldCheck
                size={16}
                className="mt-0.5 shrink-0"
                style={{ color: "var(--qp-status-ready)" }}
              />
              <div className="min-w-0">
                <div className="font-semibold">数据安全保护</div>
                <p className="qp-caption mt-0.5 mb-0">
                  采用临时文件原子替换写入；保存前检测外部修改并提示选择重新载入或覆盖；损坏文件只读保护绝不覆盖。
                </p>
              </div>
            </div>
          </div>
        </QuietSubpanel>

        <QuietSubpanel title="第一版范围与限制">
          <ul className="m-0 flex flex-col gap-2 pl-4 text-xs leading-relaxed">
            <li>支持内置 ANSI 87 键（TKL）配列，保留 x / y / w / h 字段供后续 KLE 导入扩展。</li>
            <li>支持自定义并记住数据目录（可直接指向 Obsidian 仓库内文件夹）。</li>
            <li>暂不支持连续按键（和弦快捷键，如 Ctrl+K Ctrl+S）与鼠标操作。</li>
            <li>暂不支持 PNG / SVG / HTML 导出与 USB / 蓝牙硬件监听。</li>
          </ul>
        </QuietSubpanel>
      </div>
    </div>
  );
}
