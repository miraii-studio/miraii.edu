import type { Config } from "tailwindcss";

const config: Config = {
  content: ["./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        // Primary brand color Miraii Edu: #4D7FEA
        primary: {
          50: "#eff4fe",
          100: "#dfe9fc",
          200: "#c0d3f9",
          300: "#98b5f4",
          400: "#7096ef",
          500: "#4D7FEA",
          600: "#3a65cc",
          700: "#2f51a3",
          800: "#2a4585",
          900: "#273d6c",
          DEFAULT: "#4D7FEA",
        },
      },
      fontFamily: {
        sans: ["var(--font-sans)", "system-ui", "sans-serif"],
      },
    },
  },
  plugins: [],
};

export default config;
