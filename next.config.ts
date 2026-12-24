import type { NextConfig } from "next";

// عمليات البناء الفرعية ترث القيمة نفسها، فيبقى رقم البناء واحداً
process.env.BYD_BUILD ??= Date.now().toString(36);

const nextConfig: NextConfig = {
  env: { NEXT_PUBLIC_BUILD: process.env.BYD_BUILD },
  // كل الصفحات ثابتة، فتُنشر كملفات على Cloudflare. الترويسات في public/_headers
  output: "export",
  // مؤشر التطوير يغطي شريط التنقل على الموبايل
  devIndicators: false,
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
