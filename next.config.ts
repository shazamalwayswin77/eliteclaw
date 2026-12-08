import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  experimental: {
    proxyTimeout: 75000,
  },
  async rewrites() {
    if (process.env.VERCEL === "1") {
      return [];
    }
    const backendOrigin =
      process.env.BACKEND_ORIGIN ||
      (process.env.NODE_ENV === "development" ? "http://127.0.0.1:8000" : "");
    if (!backendOrigin) {
      return [];
    }
    return [
      {
        source: "/api/:path*",
        destination: `${backendOrigin.replace(/\/$/, "")}/api/:path*`,
      },
    ];
  },
};

export default nextConfig;
