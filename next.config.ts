import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  /* config options here */
  reactStrictMode: false,
  reactCompiler: true,
  // Each year's edition keeps its own address; / always opens the current one.
  async redirects() {
    return [
      { source: "/", destination: "/2026", permanent: false },
      { source: "/wrapped", destination: "/2025/wrapped", permanent: true }, // 2025 links shared before the move
    ];
  },
};

export default nextConfig;
