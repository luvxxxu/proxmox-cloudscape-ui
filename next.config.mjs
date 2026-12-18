/** @type {import("next").NextConfig} */
const nextConfig = {
  reactCompiler: true,
  // Dev only: extra hosts (comma-separated) allowed to use HMR and other dev resources.
  allowedDevOrigins: process.env.ALLOWED_DEV_ORIGINS?.split(",").map((host) => host.trim()).filter(Boolean),
  transpilePackages: [
    "@cloudscape-design/components",
    "@cloudscape-design/component-toolkit",
    "@novnc/novnc",
  ],
};

export default nextConfig;
