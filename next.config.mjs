/** @type {import('next').NextConfig} */
const nextConfig = {
  serverExternalPackages: ['pdf-lib', 'jszip'],
  turbopack: {
    root: import.meta.dirname,
  },
};

export default nextConfig;
