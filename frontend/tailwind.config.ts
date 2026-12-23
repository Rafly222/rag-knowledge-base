import type { Config } from "tailwindcss";

const config: Config = {
  content: [
    "./src/pages/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/components/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/app/**/*.{js,ts,jsx,tsx,mdx}"
  ],
  theme: {
    extend: {
      colors: {
        ink: "#172d2a",
        forest: "#1d5448",
        mint: "#e5f4ed",
        canvas: "#f8faf8"
      },
      boxShadow: {
        soft: "0 16px 48px -24px rgba(23, 45, 42, 0.24)"
      }
    }
  },
  plugins: []
};

export default config;
