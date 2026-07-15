/** @type {import('tailwindcss').Config} */
export default {
  darkMode: "class",
  content: ["./index.html", "./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        ink: "#14261F",
        paper: "#F7F5F0",
        primary: {
          DEFAULT: "#0F6B4C",
          light: "#E4F2EC",
          dark: "#0B4E38",
        },
        accent: {
          DEFAULT: "#D9A441",
          light: "#F7ECD3",
        },
        danger: {
          DEFAULT: "#B3432B",
          light: "#F6E2DC",
        },
        slate: {
          DEFAULT: "#5B6B66",
        },
      },
      fontFamily: {
        display: ["'Space Grotesk'", "sans-serif"],
        body: ["'Inter'", "sans-serif"],
        mono: ["'IBM Plex Mono'", "monospace"],
      },
      boxShadow: {
        card: "0 1px 2px rgba(20, 38, 31, 0.06), 0 4px 16px rgba(20, 38, 31, 0.06)",
      },
      borderRadius: {
        xl2: "1.25rem",
      },
    },
  },
  plugins: [],
};
