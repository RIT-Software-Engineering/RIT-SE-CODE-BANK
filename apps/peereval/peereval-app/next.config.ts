import type { NextConfig } from "next";

const nextConfig: NextConfig = {
    basePath: process.env.NEXT_BASE_PATH || undefined,
    transpilePackages: ["@rit/peereval-components"],
};

export default nextConfig;