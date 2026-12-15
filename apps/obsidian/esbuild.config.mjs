import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import esbuild from "esbuild";

const __dirname = path.dirname(fileURLToPath(import.meta.url));

await esbuild.build({
  entryPoints: [path.join(__dirname, "src", "main.ts")],
  bundle: true,
  outfile: path.join(__dirname, "main.js"),
  format: "cjs",
  target: "es2020",
  platform: "browser",
  alias: {
    react: "preact/compat",
    "react-dom/client": "preact/compat/client",
    "react-dom": "preact/compat",
    "react/jsx-runtime": "preact/jsx-runtime",
  },
  external: [
    "obsidian",
    "electron",
    "@codemirror/autocomplete",
    "@codemirror/collab",
    "@codemirror/commands",
    "@codemirror/language",
    "@codemirror/lint",
    "@codemirror/search",
    "@codemirror/state",
    "@codemirror/view",
    "@lezer/common",
    "@lezer/highlight",
    "@lezer/lr",
  ],
  sourcemap: false,
  minify: true,
  define: {
    "process.env.NODE_ENV": '"production"',
  },
});

const tokensCss = fs.readFileSync(
  path.join(__dirname, "src", "tokens.css"),
  "utf8",
);
const embedCss = fs.readFileSync(
  path.join(__dirname, "src", "embed.css"),
  "utf8",
);
fs.writeFileSync(
  path.join(__dirname, "styles.css"),
  `${tokensCss}\n${embedCss}`,
  "utf8",
);

console.log("[obsidian] Built main.js and styles.css");
