import type { NextConfig } from 'next'
import withPWA from '@ducanh2912/next-pwa'

const nextConfig: NextConfig = {
  output: 'standalone',
  turbopack: {},
  async redirects() {
    return [
      // PDF tools live in their own category; older links point at the renamed PDF Formatting tool.
      { source: '/tools/image/pdf-splitter', destination: '/tools/pdf/pdf-formatting', permanent: true },
      { source: '/tools/image/pdf-tools', destination: '/tools/pdf/pdf-formatting', permanent: true },
      { source: '/tools/pdf/pdf-tools', destination: '/tools/pdf/pdf-formatting', permanent: true },
      { source: '/tools/image/pdf-image-converter', destination: '/tools/pdf/pdf-image-converter', permanent: true },
    ]
  },
}

export default withPWA({
  dest: 'public',
  cacheOnFrontEndNav: true,
  aggressiveFrontEndNavCaching: true,
  reloadOnOnline: true,
  disable: process.env.NODE_ENV === 'development',
  workboxOptions: {
    disableDevLogs: true,
  },
})(nextConfig)
