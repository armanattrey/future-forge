/** @type {import('tailwindcss').Config} */
export default {
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  darkMode: 'class',
  theme: {
    extend: {
      colors: {
        nova: {
          bg: '#08090C',
          panel: '#0E1016',
          card: '#141822',
          border: '#1E2330',
          hover: '#242B3B',
          silver: {
            DEFAULT: '#CBD5E1',
            light: '#F1F5F9',
            muted: '#94A3B8',
            dark: '#64748B'
          },
          status: {
            green: '#10B981',
            blue: '#38BDF8',
            amber: '#F59E0B',
            red: '#EF4444',
            purple: '#A855F7'
          }
        }
      },
      fontFamily: {
        sans: ['Inter', '-apple-system', 'BlinkMacSystemFont', 'Segoe UI', 'Roboto', 'sans-serif'],
        mono: ['JetBrains Mono', 'Fira Code', 'SF Mono', 'Menlo', 'monospace']
      },
      boxShadow: {
        'silver-glow': '0 0 20px -3px rgba(203, 213, 225, 0.12)',
        'subtle-glow': '0 0 15px -2px rgba(148, 163, 184, 0.08)',
        'panel': '0 4px 20px -2px rgba(0, 0, 0, 0.5), inset 0 1px 0 0 rgba(255, 255, 255, 0.05)',
      }
    },
  },
  plugins: [],
}
