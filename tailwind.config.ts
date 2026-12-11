import type { Config } from "tailwindcss";

const config: Config = {
  content: ["./app/**/*.{ts,tsx}", "./components/**/*.{ts,tsx}"],
  theme: {
    container: {
      center: true,
      padding: { DEFAULT: "1.25rem", sm: "2rem", lg: "3rem" },
      screens: { "2xl": "1280px" },
    },
    extend: {
      colors: {
        ivory: "#F8F7F4",
        beige: "#EDE8DF",
        ink: "#222222",
        muted: "#6E6E6E",
        accent: { DEFAULT: "#B49A72", dark: "#846A43", light: "#D9C9AF" },
        line: "#EAE7E1",
      },
      fontFamily: {
        serif: ["var(--font-serif)", "Georgia", "serif"],
        sans: ["var(--font-sans)", "system-ui", "sans-serif"],
      },
      boxShadow: {
        soft: "0 1px 2px rgba(34,34,34,0.04), 0 8px 24px -12px rgba(34,34,34,0.08)",
        lift: "0 2px 4px rgba(34,34,34,0.04), 0 24px 48px -20px rgba(34,34,34,0.16)",
      },
      letterSpacing: { widest2: "0.24em" },
    },
  },
  plugins: [],
};

export default config;
