import type { NextConfig } from "next";

// NAWA_APP: صفحات ثابتة توضع داخل تطبيق الجوال (mobile/build.mjs). tsx فقط، فلا يدخل app/api الذي يحتاج الخادم
const forApp = !!process.env.NAWA_APP;

const nextConfig: NextConfig = {
  ...(forApp && { output: "export" as const, distDir: ".next-app", pageExtensions: ["tsx"] }),
  cacheComponents: !forApp,
  partialPrefetching: !forApp,
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
