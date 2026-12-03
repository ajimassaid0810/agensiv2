/** @type {import('next').NextConfig} */
const nextConfig = {
  serverExternalPackages: ["sharp", "tesseract.js", "pdf-parse", "exceljs", "pdfkit"],
  images: {
    unoptimized: true
  }
};

export default nextConfig;
