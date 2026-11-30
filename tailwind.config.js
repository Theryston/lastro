const colors = require("./src/shared/ui/colors.json");

/** @type {import('tailwindcss').Config} */
module.exports = {
  content: ["./src/**/*.{ts,tsx}"],
  presets: [require("nativewind/preset")],
  theme: {
    extend: {
      colors,
      fontFamily: {
        body: ["Inter_400Regular"],
        emphasis: ["Inter_600SemiBold"],
        strong: ["Inter_700Bold"],
      },
      fontSize: {
        tab: ["11px", { lineHeight: "13px", letterSpacing: "-0.13px" }],
        caption: ["12px", "15px"],
        body: ["14px", "18px"],
        section: ["20px", "25px"],
        brand: ["23px", { lineHeight: "28px", letterSpacing: "-1.03px" }],
        title: ["36px", { lineHeight: "44px", letterSpacing: "-1.62px" }],
      },
      spacing: {
        screen: "22px",
        control: "14px",
        section: "24px",
      },
      borderRadius: {
        field: "12px",
        pill: "13px",
        card: "18px",
        summary: "22px",
      },
    },
  },
};
