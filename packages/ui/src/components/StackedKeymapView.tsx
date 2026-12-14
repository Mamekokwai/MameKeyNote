import { useMemo, useState, type CSSProperties } from "react";
import { ChevronDown, ChevronRight, Search, X } from "lucide-react";
import {
  collectSortedLayers,
  findKeyDef,
  formatLayerLabel,
  formatShortcut,
  getBindingsForLayer,
  getLayerKey,
  getLayoutOrDefault,
  normalizeModifiers,
  searchBindings,
  sortLayers,
  type Binding,
  type KeyDef,
  type Keymap,
  type Modifier,
} from "@mamekeynote/core";
import { getCategoryColorVars } from "../utils/categoryColor.js";

export interface StackedKeyClickContext {
  readonly layer: readonly Modifier[];
  readonly keyDef: KeyDef;
  readonly binding: Binding | undefined;
  readonly anchorEl: HTMLButtonElement;
}

export interface StackedKeymapViewProps {
  readonly keymap: Keymap;
  readonly mode: "reference" | "inline";
  /** 可选过滤层：传入时仅显示该层，未传入时堆叠显示全部有绑定的层 */
  readonly filterLayer?: readonly Modifier[];
  /** 可选额外空层（第 4 步“添加组合”功能使用） */
  readonly extraLayers?: readonly (readonly Modifier[])[];
  /** 可选点击按键回调（若未提供，默认展示只读详情条） */
  readonly onKeyClick?: (ctx: StackedKeyClickContext) => void;
  /** 可选顶栏右侧附加操作区（如第 4 步“添加组合”按钮） */
  readonly headerActions?: React.ReactNode;
}

export function StackedKeymapView({
  keymap,
  mode,
  filterLayer,
  extraLayers = [],
  onKeyClick,
  headerActions,
}: StackedKeymapViewProps) {
  const [searchQuery, setSearchQuery] = useState("");
  const [collapsedLayers, setCollapsedLayers] = useState<Set<string>>(
    () => new Set(),
  );
  const [inspected, setInspected] = useState<{
    layer: Modifier[];
    keyDef: KeyDef;
    binding?: Binding;
  } | null>(null);

  const layout = useMemo(
    () => getLayoutOrDefault(keymap.layout),
    [keymap.layout],
  );

  const allLayers = useMemo(() => {
    if (filterLayer !== undefined) {
      return [normalizeModifiers(filterLayer)];
    }
    const baseLayers = collectSortedLayers(keymap);
    if (extraLayers.length === 0) {
      return baseLayers;
    }
    return sortLayers([...baseLayers, ...extraLayers]);
  }, [extraLayers, filterLayer, keymap]);

  const searchMatches = useMemo(
    () => searchBindings(keymap, searchQuery, layout),
    [keymap, layout, searchQuery],
  );

  const hasQuery = searchQuery.trim().length > 0;

  const matchedCodesByLayer = useMemo(() => {
    const map = new Map<string, Set<string>>();
    for (const match of searchMatches) {
      let set = map.get(match.layerKey);
      if (!set) {
        set = new Set<string>();
        map.set(match.layerKey, set);
      }
      set.add(match.binding.code);
    }
    return map;
  }, [searchMatches]);

  const visibleLayers = useMemo(() => {
    if (!hasQuery) {
      return allLayers;
    }
    return allLayers.filter((layer) => {
      const key = getLayerKey(layer);
      return (matchedCodesByLayer.get(key)?.size ?? 0) > 0;
    });
  }, [allLayers, hasQuery, matchedCodesByLayer]);

  const toggleCollapse = (layerKey: string) => {
    setCollapsedLayers((prev) => {
      const next = new Set(prev);
      if (next.has(layerKey)) {
        next.delete(layerKey);
      } else {
        next.add(layerKey);
      }
      return next;
    });
  };

  return (
    <div
      className="mkn-embed-root"
      onMouseDown={(e) => {
        // 阻止点击可视化内部时把 Obsidian 实时预览切回源码模式
        e.stopPropagation();
      }}
      onClick={(e) => {
        e.stopPropagation();
      }}
    >
      {/* Embed Header: App title, Search, optional actions, Inline badge */}
      <div className="mkn-embed-header">
        <div className="mkn-embed-title-group">
          <span className="mkn-embed-app-name">{keymap.app}</span>
          <span className="mkn-embed-count">
            共 {keymap.bindings.length} 条
          </span>
        </div>

        <div className="mkn-embed-controls">
          <div className="mkn-embed-search-wrap">
            <Search size={13} className="mkn-embed-search-icon" aria-hidden="true" />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="搜索快捷键..."
              aria-label="搜索嵌入键盘快捷键"
              className="mkn-embed-search-input"
            />
            {hasQuery ? (
              <button
                type="button"
                aria-label="清空嵌入搜索"
                onClick={() => setSearchQuery("")}
                className="mkn-embed-search-clear"
              >
                <X size={12} />
              </button>
            ) : null}
          </div>

          {headerActions}

          {mode === "inline" ? (
            <span className="mkn-embed-badge" data-testid="inline-badge">
              内嵌
            </span>
          ) : null}
        </div>
      </div>

      {/* Read-only detail strip when user clicks a key without custom edit handler */}
      {!onKeyClick && inspected ? (
        <div className="mkn-embed-detail" role="region" aria-label="按键详情">
          <div className="mkn-embed-detail-main">
            <strong className="mkn-embed-detail-shortcut">
              {formatShortcut(inspected.layer, inspected.keyDef.label)}
            </strong>
            {inspected.binding ? (
              <>
                <span className="mkn-embed-detail-action">
                  {inspected.binding.action || "（未命名操作）"}
                </span>
                {inspected.binding.category ? (
                  <span className="mkn-embed-badge">
                    {inspected.binding.category}
                  </span>
                ) : null}
                {inspected.binding.note ? (
                  <span className="mkn-embed-detail-note">
                    {inspected.binding.note}
                  </span>
                ) : null}
              </>
            ) : (
              <span className="mkn-embed-detail-note">该按键在当前层未绑定</span>
            )}
          </div>
          <button
            type="button"
            aria-label="关闭按键详情"
            onClick={() => setInspected(null)}
            className="mkn-embed-icon-btn"
          >
            <X size={13} />
          </button>
        </div>
      ) : null}

      {/* Stacked Keyboards */}
      {visibleLayers.length === 0 ? (
        <div className="mkn-embed-empty">
          没有匹配「{searchQuery.trim()}」的快捷键
        </div>
      ) : (
        <div className="mkn-embed-stack">
          {visibleLayers.map((layer) => {
            const layerKey = getLayerKey(layer);
            const layerLabel = formatLayerLabel(layer);
            const layerBindings = getBindingsForLayer(keymap, layer);
            const isCollapsed = collapsedLayers.has(layerKey);
            const heldModSet = new Set<Modifier>(layer);
            const matchedCodes = matchedCodesByLayer.get(layerKey);

            const bindingByCode = new Map<string, Binding>();
            for (const b of layerBindings) {
              bindingByCode.set(b.code, b);
            }

            return (
              <section
                key={layerKey || "__default__"}
                className="mkn-embed-layer-card"
                data-layer-key={layerKey || "default"}
                aria-label={`${layerLabel}键盘`}
              >
                <button
                  type="button"
                  className="mkn-embed-layer-header"
                  aria-expanded={!isCollapsed}
                  onClick={() => toggleCollapse(layerKey)}
                >
                  <span className="mkn-embed-layer-title">
                    {isCollapsed ? (
                      <ChevronRight size={14} aria-hidden="true" />
                    ) : (
                      <ChevronDown size={14} aria-hidden="true" />
                    )}
                    <span>
                      {layerLabel} · {layerBindings.length} 条
                    </span>
                  </span>
                  {hasQuery && matchedCodes ? (
                    <span className="mkn-embed-match-count">
                      命中 {matchedCodes.size} 项
                    </span>
                  ) : null}
                </button>

                {!isCollapsed ? (
                  <div className="mkn-embed-stage">
                    <div
                      className="mkn-embed-canvas"
                      style={{
                        aspectRatio: `${layout.width} / ${layout.height}`,
                      }}
                    >
                      {layout.keys.map((keyDef) => {
                        const isHeldMod = Boolean(
                          keyDef.modifier && heldModSet.has(keyDef.modifier),
                        );
                        const binding = isHeldMod
                          ? undefined
                          : bindingByCode.get(keyDef.code);
                        const isMatched = Boolean(
                          matchedCodes?.has(keyDef.code),
                        );
                        const isInspected =
                          inspected &&
                          getLayerKey(inspected.layer) === layerKey &&
                          inspected.keyDef.code === keyDef.code;

                        const classes = ["mkn-embed-key"];
                        if (isHeldMod) {
                          classes.push("mkn-embed-key-held");
                        } else if (isMatched) {
                          classes.push("mkn-embed-key-match");
                        } else if (isInspected) {
                          classes.push("mkn-embed-key-selected");
                        }

                        let keyStyle: CSSProperties | undefined;
                        if (!isHeldMod && binding) {
                          const cat = getCategoryColorVars(binding.category);
                          keyStyle = {
                            backgroundColor: cat.bgVar,
                            color: cat.fgVar,
                          };
                        }

                        const tooltipText = isHeldMod
                          ? `${keyDef.label}（当前层按住）`
                          : binding
                            ? `${formatShortcut(layer, keyDef.label)}：${
                                binding.action || "（未命名操作）"
                              }${binding.category ? ` [${binding.category}]` : ""}${
                                binding.note ? `\n${binding.note}` : ""
                              }`
                            : `${formatShortcut(layer, keyDef.label)}（未绑定）`;

                        return (
                          <div
                            key={keyDef.code}
                            className="mkn-embed-key-slot"
                            style={{
                              left: `${(keyDef.x / layout.width) * 100}%`,
                              top: `${(keyDef.y / layout.height) * 100}%`,
                              width: `${(keyDef.w / layout.width) * 100}%`,
                              height: `${(keyDef.h / layout.height) * 100}%`,
                            }}
                          >
                            <button
                              type="button"
                              disabled={isHeldMod}
                              data-key-code={keyDef.code}
                              data-held-modifier={isHeldMod ? "true" : "false"}
                              data-search-match={isMatched ? "true" : "false"}
                              title={tooltipText}
                              className={classes.join(" ")}
                              style={keyStyle}
                              onClick={(e) => {
                                if (isHeldMod) return;
                                if (onKeyClick) {
                                  onKeyClick({
                                    layer,
                                    keyDef,
                                    binding,
                                    anchorEl: e.currentTarget,
                                  });
                                } else {
                                  setInspected({
                                    layer: [...layer],
                                    keyDef:
                                      findKeyDef(layout, keyDef.code) ?? keyDef,
                                    binding,
                                  });
                                }
                              }}
                            >
                              <span className="mkn-embed-key-label">
                                {keyDef.label}
                              </span>
                              {isHeldMod ? (
                                <span className="mkn-embed-key-held-tag">
                                  按住
                                </span>
                              ) : binding ? (
                                <span className="mkn-embed-key-action">
                                  {binding.action || "（未命名）"}
                                </span>
                              ) : (
                                <span className="mkn-embed-key-sub">
                                  {keyDef.subLabel ?? ""}
                                </span>
                              )}
                            </button>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                ) : null}
              </section>
            );
          })}
        </div>
      )}
    </div>
  );
}
