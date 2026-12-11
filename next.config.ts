import type { NextConfig } from "next";

const webappBasePath = process.env.ONYX_WEBAPP_BASE_PATH || undefined;

const nextConfig: NextConfig = {
  serverExternalPackages: ["oracledb"],
  output: "standalone",
};

if (webappBasePath) {
  nextConfig.basePath = webappBasePath;
  nextConfig.assetPrefix = webappBasePath;
}

export default nextConfig;
