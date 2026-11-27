
import type { NextConfig } from 'next';

const envDevOrigins = (
  process.env.ALLOWED_DEV_ORIGINS ??
  process.env.AUTH_ALLOWED_ORIGINS ??
  ''
)
  .split(',')
  .map((s) => s.trim().replace(/^https?:\/\//, '').replace(/\/.*$/, ''))
  .filter(Boolean);

const nextConfig: NextConfig = {
  experimental: {
    agentUpgrade: 'security',
  },
  output: 'standalone',
  allowedDevOrigins: [
    'localhost:3000',
    '127.0.0.1:3000',
    '*.ts.net',
    ...envDevOrigins,
  ],
  async rewrites() {
    const backendHost = process.env.INTERNAL_API_URL || 'http://127.0.0.1:3001';
    return [
      {
        source: '/api/backend/:path*',
        destination: `${backendHost}/api/:path*`,
      },
      {
        source: '/api/:path*',
        destination: `${backendHost}/api/:path*`,
      },
    ];
  },
  async redirects() {
    return [
      {
        source: '/employees',
        destination: '/hrm/employees',
        permanent: false,
      },
      {
        source: '/accounts',
        destination: '/admin/accounts',
        permanent: false,
      },
      {
        source: '/roles',
        destination: '/admin/roles',
        permanent: false,
      },
      {
        source: '/audit',
        destination: '/admin/audit',
        permanent: false,
      },
    ];
  },
};

export default nextConfig;
