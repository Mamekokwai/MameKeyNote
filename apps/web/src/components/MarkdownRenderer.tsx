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

function findClosingCodeSpan(text: string, start: number): number {
  let i = start + 1;
  while (i < text.length) {
    if (text[i] === "`") return i;
    i += 1;
  }
  return -1;
}

function findClosingDelimiter(
  text: string,
  start: number,
  delim: "**" | "*",
): number {
  let i = start + delim.length;
  while (i < text.length) {
    // 跳过行内代码跨度，避免 `*.json` / `RM_*` 中的星号打断加粗或斜体配对
    if (text[i] === "`") {
      const codeEnd = findClosingCodeSpan(text, i);
      if (codeEnd !== -1) {
        i = codeEnd + 1;
        continue;
      }
    }
    if (delim === "**") {
      if (text[i] === "*" && text[i + 1] === "*") {
        return i;
      }
    } else if (
      text[i] === "*" &&
      text[i + 1] !== "*" &&
      text[i - 1] !== "*"
    ) {
      return i;
    }
    i += 1;
  }
  return -1;
}

function parseLinkAt(
  text: string,
  start: number,
): { label: string; href: string; end: number } | null {
  let i = start + 1;
  let bracketDepth = 1;
  while (i < text.length && bracketDepth > 0) {
    if (text[i] === "`") {
      const codeEnd = findClosingCodeSpan(text, i);
      if (codeEnd !== -1) {
        i = codeEnd + 1;
        continue;
      }
    }
    if (text[i] === "[") bracketDepth += 1;
    else if (text[i] === "]") bracketDepth -= 1;
    i += 1;
  }
  if (bracketDepth !== 0 || text[i] !== "(") return null;
  const labelEnd = i - 1;
  let j = i + 1;
  let parenDepth = 1;
  while (j < text.length && parenDepth > 0) {
    if (text[j] === "(") parenDepth += 1;
    else if (text[j] === ")") parenDepth -= 1;
    j += 1;
  }
  if (parenDepth !== 0) return null;
  return {
    label: text.slice(start + 1, labelEnd),
    href: text.slice(i + 1, j - 1).trim(),
    end: j,
  };
}

function renderInline(
  text: string,
  onSelectDoc?: (slug: GuideSlug) => void,
): ReactNode[] {
  const nodes: ReactNode[] = [];
  let buffer = "";
  let keyIdx = 0;
  let i = 0;

  const flush = () => {
    if (buffer) {
      nodes.push(buffer);
      buffer = "";
    }
  };

  while (i < text.length) {
    const ch = text[i]!;

    // 1. 行内代码 `code`（最高优先级，内部不做嵌套解析）
    if (ch === "`") {
      const codeEnd = findClosingCodeSpan(text, i);
      if (codeEnd > i + 1) {
        flush();
        nodes.push(
          <code key={`c-${keyIdx++}`} className="mkn-web-md-inline-code">
            {text.slice(i + 1, codeEnd)}
          </code>,
        );
        i = codeEnd + 1;
        continue;
      }
    }

    // 2. 链接 [label](href)（支持内部嵌套行内代码与加粗）
    if (ch === "[") {
      const link = parseLinkAt(text, i);
      if (link) {
        flush();
        const internalSlug = resolveGuideSlugFromHref(link.href);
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
              {renderInline(link.label, onSelectDoc)}
            </a>,
          );
        } else {
          const isExternal = /^https?:\/\//i.test(link.href);
          nodes.push(
            <a
              key={`l-${keyIdx++}`}
              href={link.href}
              className="mkn-web-md-link"
              target={isExternal ? "_blank" : undefined}
              rel={isExternal ? "noreferrer" : undefined}
            >
              {renderInline(link.label, onSelectDoc)}
            </a>,
          );
        }
        i = link.end;
        continue;
      }
    }

    // 3. 加粗 **...**（跳过内部 `code` 中的星号并递归解析内部行内元素）
    if (ch === "*" && text[i + 1] === "*") {
      const boldEnd = findClosingDelimiter(text, i, "**");
      if (boldEnd > i + 2) {
        flush();
        nodes.push(
          <strong key={`b-${keyIdx++}`}>
            {renderInline(text.slice(i + 2, boldEnd), onSelectDoc)}
          </strong>,
        );
        i = boldEnd + 2;
        continue;
      }
    }

    // 4. 斜体 *...*（跳过内部 `code` 与 **）
    if (
      ch === "*" &&
      text[i + 1] !== "*" &&
      text[i + 1] !== " " &&
      i + 1 < text.length
    ) {
      const emEnd = findClosingDelimiter(text, i, "*");
      if (emEnd > i + 1) {
        flush();
        nodes.push(
          <em key={`i-${keyIdx++}`}>
            {renderInline(text.slice(i + 1, emEnd), onSelectDoc)}
          </em>,
        );
        i = emEnd + 1;
        continue;
      }
    }

    buffer += ch;
    i += 1;
  }

  flush();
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
