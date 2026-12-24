import { Fragment, type ReactNode } from "react";
import { resolveGuideSlugFromHref, type GuideSlug } from "../docs/guideData.js";

export interface MarkdownRendererProps {
  readonly markdown: string;
  readonly onSelectDoc?: (slug: GuideSlug) => void;
}

type MdBlock =
  | { type: "heading"; level: 1 | 2 | 3 | 4; text: string }
  | { type: "paragraph"; text: string }
  | { type: "blockquote"; text: string }
  | { type: "code"; lang: string; code: string }
  | { type: "ul"; items: string[] }
  | { type: "ol"; items: string[] }
  | { type: "table"; headers: string[]; rows: string[][] }
  | { type: "hr" };

function splitTableRow(line: string): string[] {
  const trimmed = line.trim().replace(/^\|/, "").replace(/\|$/, "");
  return trimmed.split("|").map((cell) => cell.trim());
}

function isTableSeparator(line: string): boolean {
  const trimmed = line.trim();
  if (!trimmed.includes("-")) return false;
  const cells = splitTableRow(trimmed);
  return cells.length > 0 && cells.every((c) => /^:?-{2,}:?$/.test(c));
}

export function parseMarkdownBlocks(raw: string): MdBlock[] {
  const lines = raw.replace(/\r\n/g, "\n").split("\n");
  const blocks: MdBlock[] = [];
  let i = 0;

  while (i < lines.length) {
    const line = lines[i]!;
    const trimmed = line.trim();

    if (!trimmed) {
      i += 1;
      continue;
    }

    // 围栏代码块（支持 3 个或更多反引号，例如 ````markdown）
    const fenceMatch = trimmed.match(/^(`{3,})(.*)$/);
    if (fenceMatch) {
      const fence = fenceMatch[1]!;
      const lang = (fenceMatch[2] ?? "").trim();
      const codeLines: string[] = [];
      i += 1;
      while (i < lines.length) {
        if (lines[i]!.trim().startsWith(fence) && lines[i]!.trim() === fence) {
          i += 1;
          break;
        }
        codeLines.push(lines[i]!);
        i += 1;
      }
      blocks.push({ type: "code", lang, code: codeLines.join("\n") });
      continue;
    }

    // 分割线
    if (/^---+$/.test(trimmed)) {
      blocks.push({ type: "hr" });
      i += 1;
      continue;
    }

    // 标题
    const headingMatch = trimmed.match(/^(#{1,4})\s+(.+)$/);
    if (headingMatch) {
      blocks.push({
        type: "heading",
        level: headingMatch[1]!.length as 1 | 2 | 3 | 4,
        text: headingMatch[2]!.trim(),
      });
      i += 1;
      continue;
    }

    // 引用块
    if (trimmed.startsWith(">")) {
      const quoteLines: string[] = [];
      while (i < lines.length && lines[i]!.trim().startsWith(">")) {
        quoteLines.push(lines[i]!.trim().replace(/^>\s?/, ""));
        i += 1;
      }
      blocks.push({ type: "blockquote", text: quoteLines.join(" ") });
      continue;
    }

    // GFM 表格
    if (
      trimmed.startsWith("|") &&
      i + 1 < lines.length &&
      isTableSeparator(lines[i + 1]!)
    ) {
      const headers = splitTableRow(trimmed);
      i += 2;
      const rows: string[][] = [];
      while (i < lines.length && lines[i]!.trim().startsWith("|")) {
        rows.push(splitTableRow(lines[i]!));
        i += 1;
      }
      blocks.push({ type: "table", headers, rows });
      continue;
    }

    // 无序列表
    if (/^[-*]\s+/.test(trimmed)) {
      const items: string[] = [];
      while (i < lines.length && /^\s*[-*]\s+/.test(lines[i]!)) {
        items.push(lines[i]!.trim().replace(/^[-*]\s+/, ""));
        i += 1;
      }
      blocks.push({ type: "ul", items });
      continue;
    }

    // 有序列表
    if (/^\d+\.\s+/.test(trimmed)) {
      const items: string[] = [];
      while (i < lines.length && /^\s*\d+\.\s+/.test(lines[i]!)) {
        items.push(lines[i]!.trim().replace(/^\d+\.\s+/, ""));
        i += 1;
      }
      blocks.push({ type: "ol", items });
      continue;
    }

    // 普通段落
    const paraLines: string[] = [];
    while (i < lines.length) {
      const cur = lines[i]!.trim();
      if (
        !cur ||
        /^(`{3,})/.test(cur) ||
        /^#{1,4}\s+/.test(cur) ||
        cur.startsWith(">") ||
        /^[-*]\s+/.test(cur) ||
        /^\d+\.\s+/.test(cur) ||
        /^---+$/.test(cur) ||
        (cur.startsWith("|") &&
          i + 1 < lines.length &&
          isTableSeparator(lines[i + 1]!))
      ) {
        break;
      }
      paraLines.push(cur);
      i += 1;
    }
    blocks.push({ type: "paragraph", text: paraLines.join(" ") });
  }

  return blocks;
}

function renderInline(
  text: string,
  onSelectDoc?: (slug: GuideSlug) => void,
): ReactNode[] {
  const nodes: ReactNode[] = [];
  // 匹配：`code` | [label](href) | **bold** | *italic*
  const tokenRe =
    /`([^`]+)`|\[([^\]]+)\]\(([^)]+)\)|\*\*([^*]+)\*\*|\*([^*]+)\*/g;
  let lastIndex = 0;
  let keyIdx = 0;
  let m: RegExpExecArray | null;

  while ((m = tokenRe.exec(text)) !== null) {
    if (m.index > lastIndex) {
      nodes.push(text.slice(lastIndex, m.index));
    }

    if (m[1] !== undefined) {
      nodes.push(
        <code key={`c-${keyIdx++}`} className="mkn-web-md-inline-code">
          {m[1]}
        </code>,
      );
    } else if (m[2] !== undefined && m[3] !== undefined) {
      const label = m[2];
      const href = m[3].trim();
      const internalSlug = resolveGuideSlugFromHref(href);
      if (internalSlug && onSelectDoc) {
        nodes.push(
          <a
            key={`l-${keyIdx++}`}
            href={`#/docs/${internalSlug}`}
            className="mkn-web-md-link"
            onClick={(e) => {
              e.preventDefault();
              onSelectDoc(internalSlug);
            }}
          >
            {renderInline(label, onSelectDoc)}
          </a>,
        );
      } else {
        const isExternal = /^https?:\/\//i.test(href);
        nodes.push(
          <a
            key={`l-${keyIdx++}`}
            href={href}
            className="mkn-web-md-link"
            target={isExternal ? "_blank" : undefined}
            rel={isExternal ? "noreferrer" : undefined}
          >
            {renderInline(label, onSelectDoc)}
          </a>,
        );
      }
    } else if (m[4] !== undefined) {
      nodes.push(
        <strong key={`b-${keyIdx++}`}>
          {renderInline(m[4], onSelectDoc)}
        </strong>,
      );
    } else if (m[5] !== undefined) {
      nodes.push(
        <em key={`i-${keyIdx++}`}>{renderInline(m[5], onSelectDoc)}</em>,
      );
    }

    lastIndex = tokenRe.lastIndex;
  }

  if (lastIndex < text.length) {
    nodes.push(text.slice(lastIndex));
  }
  return nodes;
}

export function MarkdownRenderer({
  markdown,
  onSelectDoc,
}: MarkdownRendererProps) {
  const blocks = parseMarkdownBlocks(markdown);

  return (
    <div className="mkn-web-md">
      {blocks.map((block, idx) => {
        switch (block.type) {
          case "heading": {
            const inner = renderInline(block.text, onSelectDoc);
            if (block.level === 1) {
              return (
                <h1 key={idx} className="mkn-web-md-h1">
                  {inner}
                </h1>
              );
            }
            if (block.level === 2) {
              return (
                <h2 key={idx} className="mkn-web-md-h2">
                  {inner}
                </h2>
              );
            }
            if (block.level === 3) {
              return (
                <h3 key={idx} className="mkn-web-md-h3">
                  {inner}
                </h3>
              );
            }
            return (
              <h4 key={idx} className="mkn-web-md-h4">
                {inner}
              </h4>
            );
          }
          case "paragraph":
            return (
              <p key={idx} className="mkn-web-md-p">
                {renderInline(block.text, onSelectDoc)}
              </p>
            );
          case "blockquote":
            return (
              <blockquote key={idx} className="mkn-web-md-quote">
                {renderInline(block.text, onSelectDoc)}
              </blockquote>
            );
          case "code":
            return (
              <pre key={idx} className="mkn-web-md-pre">
                <code>{block.code}</code>
              </pre>
            );
          case "ul":
            return (
              <ul key={idx} className="mkn-web-md-ul">
                {block.items.map((item, j) => (
                  <li key={j}>{renderInline(item, onSelectDoc)}</li>
                ))}
              </ul>
            );
          case "ol":
            return (
              <ol key={idx} className="mkn-web-md-ol">
                {block.items.map((item, j) => (
                  <li key={j}>{renderInline(item, onSelectDoc)}</li>
                ))}
              </ol>
            );
          case "table":
            return (
              <div key={idx} className="mkn-web-md-table-wrap">
                <table className="mkn-web-md-table">
                  <thead>
                    <tr>
                      {block.headers.map((h, j) => (
                        <th key={j}>{renderInline(h, onSelectDoc)}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {block.rows.map((row, rIdx) => (
                      <tr key={rIdx}>
                        {row.map((cell, cIdx) => (
                          <td key={cIdx}>
                            <Fragment>{renderInline(cell, onSelectDoc)}</Fragment>
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            );
          case "hr":
            return <hr key={idx} className="mkn-web-md-hr" />;
        }
      })}
    </div>
  );
}
