/** @type {import('tailwindcss').Config} */
export default {
  content: ["./index.html", "./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        background: "#f3ede2",
        foreground: "#1a1715",
        border: "rgba(26,23,21,0.12)",
        primary: "#a04d2c",
        primaryMuted: "rgba(160,77,44,0.10)",
        danger: "#b42318",
        warning: "#b54708",
        paper: "#fdfaf3",
        surface: "#faf6ec",
        surface2: "#f7f2e6",
        accentDeep: "#7d3a1f",
      },
      boxShadow: {
        panel: "0 18px 44px rgba(77, 54, 37, 0.10), 0 1px 2px rgba(77, 54, 37, 0.08)",
      },
    },
  },
  plugins: [],
};
