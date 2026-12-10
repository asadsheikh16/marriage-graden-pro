/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  serverExternalPackages: ['pdfkit'],
  outputFileTracingIncludes: { '/g/*/bookings/*/pdf': ['./node_modules/@fontsource/noto-sans-devanagari/files/noto-sans-devanagari-{latin,devanagari}-{400,700}-normal.woff'] },
  // Vercel ka response header chhupa do (chhota surface, koi downside nahi)
  poweredByHeader: false,
  images: {
    // Venue photos owner ke diye URL se aate hain (koi bhi https host ho sakta hai).
    // next/image se photos apne aap chhote/optimized hokar jaate hain - phone par page halka.
    remotePatterns: [{ protocol: 'https', hostname: '**' }],
  },
};
export default nextConfig;
