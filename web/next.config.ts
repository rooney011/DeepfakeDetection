import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  transpilePackages: ["@deepfake/contract", "@deepfake/engine"],
};

export default nextConfig;
