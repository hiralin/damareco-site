import { bindings, defineConfig } from "cf/config";

// 保存画面のカードの管理ページ（https://cards.damareco.com）。npm run deploy で公開する。
// GITHUB_CLIENT_SECRET は、ここに書かず Cloudflare の secret に入れる（README.md）
export default defineConfig({
  worker: {
    name: "damareco-cards",
    compatibilityDate: "2026-12-01",
    entrypoint: "src/worker.js",
    domains: ["cards.damareco.com"],
    workersDev: false,
    previewUrls: false,
    env: {
      ASSETS: bindings.assets(),
      GITHUB_CLIENT_SECRET: bindings.secret(),
    },
  },
});
