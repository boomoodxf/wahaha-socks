/** @type {import('tailwindcss').Config} */

export default {
  darkMode: "class",
  content: ["./index.html", "./src/**/*.{js,ts,jsx,tsx}"],
  theme: {
    container: {
      center: true,
    },
    extend: {
      colors: {
        canvas: "#F5F6F8",
        surface: "#FFFFFF",
        "surface-2": "#F1F2F5",
        ink: {
          DEFAULT: "#1A1C1F",
          2: "#5F6672",
          3: "#9AA1AC",
        },
        brand: {
          DEFAULT: "#3482FF",
          dark: "#246BE0",
          soft: "#E9F1FF",
          softer: "#F4F8FF",
        },
        danger: "#FF5A5F",
      },
      borderRadius: {
        card: "22px",
        sheet: "28px",
        chip: "14px",
        control: "16px",
      },
      boxShadow: {
        "miuix-card":
          "0 1px 2px rgba(24,30,48,0.03), 0 10px 24px -16px rgba(24,30,48,0.22)",
        "miuix-sheet": "0 -12px 40px rgba(24,30,48,0.14)",
        "miuix-dock":
          "0 14px 36px -10px rgba(24,30,48,0.24), 0 2px 6px rgba(24,30,48,0.04)",
        "miuix-fab": "0 8px 20px -6px rgba(52,130,255,0.55)",
        "miuix-btn": "0 8px 20px -10px rgba(52,130,255,0.65)",
      },
      transitionTimingFunction: {
        miuix: "cubic-bezier(0.22, 0.61, 0.36, 1)",
      },
    },
  },
  plugins: [],
};
