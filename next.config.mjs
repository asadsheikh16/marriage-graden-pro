/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  // Vercel ka response header chhupa do (chhota surface, koi downside nahi)
  poweredByHeader: false,
  images: {
    // Venue photos owner ke diye URL se aate hain (koi bhi https host ho sakta hai).
    // next/image se photos apne aap chhote/optimized hokar jaate hain - phone par page halka.
    remotePatterns: [{ protocol: 'https', hostname: '**' }],
  },
};
export default nextConfig;
