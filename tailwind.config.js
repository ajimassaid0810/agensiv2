/** @type {import('tailwindcss').Config} */
module.exports = {
  content: [
    "./src/app/**/*.{js,jsx}",
    "./src/components/**/*.{js,jsx}",
    "./src/lib/**/*.{js,jsx}"
  ],
  theme: {
    extend: {
      fontFamily: {
        sans: ["var(--font-inter)", "Inter", "Segoe UI", "system-ui", "-apple-system", "Roboto", "Helvetica Neue", "Arial", "sans-serif"]
      },
      colors: {
        brand: {
          primary: "var(--brand-primary, #17803A)",
          secondary: "var(--brand-secondary, #7CC62A)"
        },
        // BringAs platform palette (see src/lib/brand.js)
        bringas: {
          DEFAULT: "#17803A",
          hover: "#0F6A2F",
          dark: "#0B5A33",
          darker: "#073F23",
          light: "#7CC62A",
          soft: "#EAF5EC"
        }
      }
    }
  },
  plugins: []
};

