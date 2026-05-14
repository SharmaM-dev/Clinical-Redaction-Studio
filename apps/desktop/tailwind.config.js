/** @type {import('tailwindcss').Config} */
export default {
  content: ["./index.html", "./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        background: "#eef2f5",
        foreground: "#15171a",
        border: "#d7dde6",
        primary: "#0f766e",
        primaryMuted: "#d8f3ef",
        danger: "#b42318",
        warning: "#b54708",
      },
      boxShadow: {
        panel: "0 12px 32px rgba(15, 23, 42, 0.06), 0 1px 2px rgba(15, 23, 42, 0.06)",
      },
    },
  },
  plugins: [],
};
