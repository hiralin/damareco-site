import { defineWranglerConfig } from "wrangler/experimental-config";

// cf が組み立てに使う。配るファイルの場所だけを書く（ほかは cloudflare.config.ts）
export default defineWranglerConfig({ assetsDirectory: "./site" });
