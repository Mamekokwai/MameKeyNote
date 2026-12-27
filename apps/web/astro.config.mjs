import path from "node:path";
import { fileURLToPath } from "node:url";
import react from "@astrojs/react";
import sitemap from "@astrojs/sitemap";
import tailwindcss from "@tailwindcss/vite";
import { defineConfig, passthroughImageService } from "astro/config";

const __dirname = path.dirname(fileURLToPath(import.meta.url));

export default defineConfig({
  site: "https://mamekeynote.nywerya.xyz",
  output: "static",
  trailingSlash: "always",
  image: {
    service: passthroughImageService(),
  },
  integrations: [
    react(),
    sitemap({
      i18n: {
        defaultLocale: "zh",
        locales: {
          zh: "zh-CN",
          en: "en",
        },
      },
      filter: (page) => !page.includes("/keymaps/"),
    }),
  ],
  vite: {
    plugins: [tailwindcss()],
    server: {
      port: 1421,
      fs: {
        allow: [path.resolve(__dirname, "../..")],
      },
    },
  },
});
