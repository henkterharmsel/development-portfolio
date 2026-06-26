import type { NextConfig } from "next";

const config: NextConfig = {
  transpilePackages: ["@vault/api", "@vault/contracts", "@vault/shared"],
  eslint: { ignoreDuringBuilds: true },
  webpack(webpackConfig: { resolve?: { extensionAlias?: Record<string, string[]> } }) {
    // The transpiled packages use NodeNext .js specifiers in their TS source.
    // Webpack can't resolve them directly against .ts files, so map .js -> .ts/.tsx.
    webpackConfig.resolve ??= {};
    webpackConfig.resolve.extensionAlias = {
      ".js": [".ts", ".tsx", ".js"],
      ".mjs": [".mts", ".mjs"],
      ".cjs": [".cts", ".cjs"],
    };
    return webpackConfig;
  },
};
export default config;
