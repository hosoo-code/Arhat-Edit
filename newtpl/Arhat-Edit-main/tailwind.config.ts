import type { Config } from "tailwindcss";

const config: Config = {
  content: ["./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      opacity: Object.fromEntries(Array.from({ length: 101 }, (_, i) => [String(i), String(i / 100)])),
      colors: {
        ink: {
          950: "#05060a",
          900: "#0a0c14",
          800: "#11141f",
          700: "#191d2b",
          600: "#242939",
        },
        gold: {
          400: "#ffd76a",
          500: "#f4bf42",
          600: "#d99b21",
        },
        arhat: {
          cyan: "#3ddcff",
          violet: "#8b5cf6",
          pink: "#ff4d8d",
        },
      },
      fontFamily: {
        sans: ["var(--font-sans)", "system-ui", "-apple-system", "Segoe UI", "sans-serif"],
        display: ["var(--font-display)", "Impact", "sans-serif"],
      },
      borderRadius: { "4xl": "2rem" },
      boxShadow: {
        glass: "0 20px 60px -20px rgba(0,0,0,.7)",
        glow: "0 0 40px -8px rgba(61,220,255,.45)",
      },
      keyframes: {
        floaty: { "0%,100%": { transform: "translateY(0)" }, "50%": { transform: "translateY(-8px)" } },
        shimmer: { "100%": { transform: "translateX(100%)" } },
        fadeup: { from: { opacity: "0", transform: "translateY(12px)" }, to: { opacity: "1", transform: "none" } },
      },
      animation: {
        floaty: "floaty 6s ease-in-out infinite",
        fadeup: "fadeup .45s cubic-bezier(.22,1,.36,1) both",
      },
    },
  },
  plugins: [],
};
export default config;
