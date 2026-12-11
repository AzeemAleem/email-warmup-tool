/** @type {import('next').NextConfig} */
const nextConfig = {
  experimental: {
    serverActions: {
      // Dev may bind 3000 or 3001 when 3000 is already taken
      allowedOrigins: ["localhost:3000", "localhost:3001"],
    },
    serverComponentsExternalPackages: ["imapflow", "@prisma/client", "nodemailer"],
    optimizePackageImports: ["@heroicons/react", "date-fns", "recharts"],
  },
};

export default nextConfig;
