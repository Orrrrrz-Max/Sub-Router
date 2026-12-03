/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,jsx}'],
  darkMode: 'class',
  safelist: [
    // Dark theme uses dynamic accent colors
    { pattern: /border-(emerald|cyan|violet)-500\/(10|15|20|25)/ },
    { pattern: /bg-(emerald|cyan|violet)-500\/(10|15)/ },
    { pattern: /text-(emerald|cyan|violet)-400/ },
    { pattern: /from-(emerald|cyan|violet)-500\/(50|10)/ },
    { pattern: /to-(emerald|cyan|violet|teal)-500\/(10)/ },
  ],
  theme: {
    extend: {
      fontFamily: {
        sans: ['system-ui', '-apple-system', 'BlinkMacSystemFont', 'Segoe UI', 'Roboto', 'Helvetica Neue', 'Arial', 'Noto Sans SC', 'Microsoft YaHei', 'sans-serif'],
        heading: ['system-ui', '-apple-system', 'BlinkMacSystemFont', 'Segoe UI', 'Roboto', 'Helvetica Neue', 'Arial', 'Noto Sans SC', 'Microsoft YaHei', 'sans-serif'],
        mono: ['ui-monospace', 'SFMono-Regular', 'Menlo', 'Monaco', 'Consolas', 'Liberation Mono', 'Courier New', 'monospace'],
      },
      colors: {
        /* Brand ramp resolves through CSS variables so a theme can swap the
           entire accent family (B.AI uses pure ink) without touching markup.
           :root holds the indigo defaults, so existing themes are unchanged. */
        brand: {
          50: 'rgb(var(--brand-50) / <alpha-value>)',
          100: 'rgb(var(--brand-100) / <alpha-value>)',
          200: 'rgb(var(--brand-200) / <alpha-value>)',
          300: 'rgb(var(--brand-300) / <alpha-value>)',
          400: 'rgb(var(--brand-400) / <alpha-value>)',
          500: 'rgb(var(--brand-500) / <alpha-value>)',
          600: 'rgb(var(--brand-600) / <alpha-value>)',
          700: 'rgb(var(--brand-700) / <alpha-value>)',
          800: 'rgb(var(--brand-800) / <alpha-value>)',
          900: 'rgb(var(--brand-900) / <alpha-value>)',
        },
        /* Theme-aware page colors via CSS variables */
        page: {
          DEFAULT: 'rgb(var(--page-text) / <alpha-value>)',
          secondary: 'rgb(var(--page-text-secondary) / <alpha-value>)',
          muted: 'rgb(var(--page-text-muted) / <alpha-value>)',
          label: 'rgb(var(--page-label) / <alpha-value>)',
          link: 'rgb(var(--page-link) / <alpha-value>)',
          success: 'rgb(var(--page-success-text) / <alpha-value>)',
          warning: 'rgb(var(--page-warning-text) / <alpha-value>)',
          danger: 'rgb(var(--page-danger-text) / <alpha-value>)',
          info: 'rgb(var(--page-info-text) / <alpha-value>)',
        },
      },
      animation: {
        'star-movement-bottom': 'star-movement-bottom linear infinite alternate',
        'star-movement-top': 'star-movement-top linear infinite alternate',
        'fade-in': 'fade-in 0.5s ease-out',
        'slide-up': 'slide-up 0.5s ease-out',
      },
      keyframes: {
        'star-movement-bottom': {
          '0%': { transform: 'translate(0%, 0%)', opacity: '1' },
          '100%': { transform: 'translate(-100%, 0%)', opacity: '0' },
        },
        'star-movement-top': {
          '0%': { transform: 'translate(0%, 0%)', opacity: '1' },
          '100%': { transform: 'translate(100%, 0%)', opacity: '0' },
        },
        'fade-in': {
          '0%': { opacity: '0' },
          '100%': { opacity: '1' },
        },
        'slide-up': {
          '0%': { opacity: '0', transform: 'translateY(20px)' },
          '100%': { opacity: '1', transform: 'translateY(0)' },
        },
      },
    },
  },
  plugins: [],
};
