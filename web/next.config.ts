import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  transpilePackages: ["@dfd/contract", "@dfd/engine"],
};

export default nextConfig;
