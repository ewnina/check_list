import type { Config } from "tailwindcss";

const token = (nombre: string) => ({
  DEFAULT: `hsl(var(--${nombre}))`,
  foreground: `hsl(var(--${nombre}-foreground))`,
});

export default {
  darkMode: ["class"],
  content: [
    "./pages/**/*.{js,ts,jsx,tsx,mdx}",
    "./components/**/*.{js,ts,jsx,tsx,mdx}",
    "./app/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/**/*.{js,ts,jsx,tsx,mdx}",
  ],
  theme: {
    extend: {
      colors: {
        background: "hsl(var(--background))",
        foreground: "hsl(var(--foreground))",
        card: token("card"),
        popover: token("popover"),
        primary: token("primary"),
        secondary: token("secondary"),
        muted: token("muted"),
        accent: token("accent"),
        destructive: token("destructive"),
        danger: token("destructive"),
        success: token("success"),
        info: token("info"),
        warning: token("warning"),
        brand: token("brand"),
        border: "hsl(var(--border))",
        input: "hsl(var(--input))",
        ring: "hsl(var(--ring))",
        sidebar: {
          bg: "hsl(var(--sidebar-bg))",
          text: "hsl(var(--sidebar-text))",
          hover: "hsl(var(--sidebar-hover))",
        },
        navbar: "hsl(var(--navbar-bg))",
      },
      borderRadius: {
        lg: "var(--radius)",
        md: "calc(var(--radius) - 2px)",
        sm: "calc(var(--radius) - 4px)",
      },
      boxShadow: {
        card: "0 0 1px rgba(0,0,0,.125), 0 1px 3px rgba(0,0,0,.2)",
      },
    },
  },
  plugins: [require("tailwindcss-animate")],
} satisfies Config;
