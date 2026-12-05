/** @type {import('next').NextConfig} */
const nextConfig = {
  turbopack: {},
  experimental: {
    serverActions: {
      // The Hevy import sends the whole CSV through a server action, and
      // Next's 1 MB default rejects a long-time lifter's export. Vercel caps
      // request bodies at 4.5 MB, so going higher would not help. Keep in
      // step with MAX_IMPORT_BYTES in app/(app)/account/import/page.tsx.
      bodySizeLimit: '4mb',
    },
  },
};

export default nextConfig;
