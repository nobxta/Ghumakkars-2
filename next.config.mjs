/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  // Optional: lets a second local dev server run without sharing `.next`.
  ...(process.env.NEXT_DIST_DIR ? { distDir: process.env.NEXT_DIST_DIR } : {}),
  poweredByHeader: false,
  compress: true,
  images: {
    formats: ['image/avif', 'image/webp'],
    minimumCacheTTL: 60 * 60 * 24 * 30, // 30 days
    remotePatterns: [
      { protocol: 'https', hostname: 'res.cloudinary.com' },
      { protocol: 'https', hostname: 'images.unsplash.com' },
      { protocol: 'https', hostname: 'plus.unsplash.com' },
      // Photos in the travel guides (lib/destinations.ts)
      { protocol: 'https', hostname: '4cornersoftheworld.blog' },
      { protocol: 'https', hostname: 'apnayatra.com' },
      { protocol: 'https', hostname: 'd2rdhxfof4qmbb.cloudfront.net' },
      { protocol: 'https', hostname: 'discoverkullumanali.in' },
      { protocol: 'https', hostname: 'hblimg.mmtcdn.com' },
      { protocol: 'https', hostname: 'i0.wp.com' },
      { protocol: 'https', hostname: 'img.avianexperiences.com' },
      { protocol: 'https', hostname: 'indotoursadventures.com' },
      { protocol: 'https', hostname: 'media.holidify.com' },
      { protocol: 'https', hostname: 'mussoorietourism.co.in' },
      { protocol: 'https', hostname: 's7ap1.scene7.com' },
      { protocol: 'https', hostname: 'themanorhousehomestays.com' },
      { protocol: 'https', hostname: 'thumb.wikimedia.org' },
    ],
  },
  experimental: {
    optimizePackageImports: ['lucide-react'],
    // Boots WhatsApp when the server starts (see instrumentation.ts).
    instrumentationHook: true,
    // Node-only libs used by the in-process WhatsApp service — load them from
    // node_modules at runtime instead of bundling them.
    serverComponentsExternalPackages: ['@whiskeysockets/baileys', 'pino', 'qrcode', 'jimp', 'link-preview-js', 'sharp', 'unpdf', 'imapflow', 'mailparser'],
  },
  async headers() {
    return [
      {
        source: '/:all*(svg|jpg|jpeg|png|webp|avif|ico)',
        headers: [{ key: 'Cache-Control', value: 'public, max-age=2592000, immutable' }],
      },
      // Production chunk names are content-hashed, so caching forever is safe.
      // In `next dev` the names never change, so this would pin stale JS in
      // the browser and cause hydration mismatches after every edit.
      // (A dev-only `Clear-Site-Data: "cache"` rule used to live here. It wiped
      // the browser cache on every page load, so every navigation in dev
      // re-downloaded all JS/CSS/fonts/images — removed.)
      ...(process.env.NODE_ENV === 'production'
        ? [{
            source: '/_next/static/:path*',
            headers: [{ key: 'Cache-Control', value: 'public, max-age=31536000, immutable' }],
          }]
        : []),
    ];
  },
};

export default nextConfig;

