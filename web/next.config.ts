import type { NextConfig } from 'next';

const api = process.env.BLOG_API_URL || 'http://127.0.0.1:8001';
const config: NextConfig = {
  poweredByHeader: false,
  agentRules: false,
  experimental: { agentUpgrade: false },
  async rewrites() {
    return [
      { source: '/api/:path*', destination: api + '/api/:path*' },
      { source: '/media/:path*', destination: api + '/media/:path*' },
      { source: '/healthz', destination: api + '/healthz' },
    ];
  },
};
export default config;
