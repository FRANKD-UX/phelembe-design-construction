import type { NextConfig } from "next";

const basePath = process.env.NEXT_PUBLIC_BASE_PATH ?? "";

const config: NextConfig = {
  output: "export",
  agentRules: false,
  experimental: { useTypeScriptCli: false, agentUpgrade: false },
  trailingSlash: true,
  basePath,
  images: { unoptimized: true },
};

export default config;
