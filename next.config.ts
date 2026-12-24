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
      // Image-style tools moved from Visual & Design to Image Tools.
      { source: '/tools/visual/image-annotator', destination: '/tools/image/image-annotator', permanent: true },
      { source: '/tools/visual/watermark-studio', destination: '/tools/image/watermark-studio', permanent: true },
      { source: '/tools/visual/photo-redact', destination: '/tools/image/photo-redact', permanent: true },
      { source: '/tools/visual/avatar-cropper', destination: '/tools/image/avatar-cropper', permanent: true },
      { source: '/tools/visual/image-diff', destination: '/tools/image/image-diff', permanent: true },
      { source: '/tools/visual/color-histogram', destination: '/tools/image/color-histogram', permanent: true },
      { source: '/tools/visual/dither-lab', destination: '/tools/image/dither-lab', permanent: true },
      // Merged tools: Citation Generator and Calculator were replaced by their richer siblings.
      { source: '/tools/docs/citations', destination: '/tools/education/citations', permanent: true },
      { source: '/tools/education/citation-generator', destination: '/tools/education/citations', permanent: true },
      { source: '/tools/office/calculator', destination: '/tools/education/scientific-calculator', permanent: true },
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
