import type { Config } from "tailwindcss";

const config: Config = {
  content: [
    "./pages/**/*.{js,ts,jsx,tsx,mdx}",
    "./components/**/*.{js,ts,jsx,tsx,mdx}",
    "./app/**/*.{js,ts,jsx,tsx,mdx}",
  ],
  theme: {
    extend: {
      colors: {
        // The admin mailbox; values and dark theme in app/admin/mail-theme.css
        mail: {
          'bg': 'var(--m-bg)',
          'card': 'var(--m-card)',
          'sunk': 'var(--m-sunk)',
          'hover': 'var(--m-hover)',
          'select': 'var(--m-select)',
          'ink': 'var(--m-ink)',
          'soft': 'var(--m-soft)',
          'mute': 'var(--m-mute)',
          'line': 'var(--m-line)',
          'edge': 'var(--m-edge)',
          'accent': 'var(--m-accent)',
          'accent-hover': 'var(--m-accent-hover)',
          'accent-press': 'var(--m-accent-press)',
          'tint': 'var(--m-tint)',
          'tint-ink': 'var(--m-tint-ink)',
          'ok': 'var(--m-ok)',
          'ok-bg': 'var(--m-ok-bg)',
          'warn': 'var(--m-warn)',
          'warn-bg': 'var(--m-warn-bg)',
          'bad': 'var(--m-bad)',
          'bad-bg': 'var(--m-bad-bg)',
          'star': 'var(--m-star)',
          'solid': 'var(--m-solid)',
          'solid-ink': 'var(--m-solid-ink)',
        },
        primary: {
          50: '#F8F6FF',
          100: '#F3F0FF',
          200: '#E9D5FF',
          300: '#DDD6FE',
          400: '#C4B5FD',
          500: '#A78BFA',
          600: '#8B5CF6',
          700: '#7C3AED',
          800: '#6D28D9',
          900: '#5B21B6',
        },
        purple: {
          50: '#F8F6FF',
          100: '#F3F0FF',
          200: '#E9D5FF',
          300: '#DDD6FE',
          400: '#C4B5FD',
          500: '#A78BFA',
          600: '#8B5CF6',
          700: '#7C3AED',
          800: '#6D28D9',
          900: '#5B21B6',
        },
      },
      backgroundImage: {
        "gradient-radial": "radial-gradient(var(--tw-gradient-stops))",
        "gradient-conic": "conic-gradient(from 180deg at 50% 50%, var(--tw-gradient-stops))",
      },
    },
  },
  plugins: [],
};
export default config;

