import type { NextConfig } from 'next';

const api = process.env.BLOG_API_URL || 'http://127.0.0.1:8001';
const config: NextConfig = {
  poweredByHeader: false,
  agentRules: false,
  experimental: { agentUpgrade: false },
  // 浏览器通过与页面相同的域名访问 API 和媒体，容器内部地址由 Next.js 代理。
  async rewrites() {
    return [
      { source: '/api/:path*', destination: api + '/api/:path*' },
      { source: '/media/:path*', destination: api + '/media/:path*' },
      { source: '/healthz', destination: api + '/healthz' },
    ];
  },
};
export default config;
