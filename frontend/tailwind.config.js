/** @type {import('tailwindcss').Config} */
export default {
  content: ["./index.html", "./src/**/*.{js,ts,jsx,tsx}"],
  theme: {
    extend: {
      fontFamily: {
        sans: ["Inter", "system-ui", "-apple-system", "sans-serif"],
        display: ["Plus Jakarta Sans", "Inter", "system-ui", "sans-serif"],
        cursive: ["Dancing Script", "Brush Script MT", "cursive"],
      },
      colors: {
        canvas: "#F8FAFC",
        navy: "#0B2A5B",
        primary: "#1D4ED8",
        ink: "#1E293B",
        muted: "#64748B",
        danger: "#B91C1C",
        border: "#E2E8F0",
      },
    },
  },
  plugins: [],
};
