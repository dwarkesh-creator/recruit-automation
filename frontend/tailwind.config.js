/** @type {import('tailwindcss').Config} */
export default {
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  theme: {
    extend: {
      fontFamily: {
        display: ['"Plus Jakarta Sans"', 'Inter', 'system-ui', 'sans-serif'],
        serif: ['"Instrument Serif"', 'Georgia', 'serif'],
        sans: ['Inter', 'system-ui', '-apple-system', 'sans-serif'],
        mono: ['"JetBrains Mono"', 'ui-monospace', 'monospace'],
      },
      colors: {
        ink: '#F8EFEA',
        canvas: '#0D0502',
        surface: {
          DEFAULT: '#180D08',
          elevated: '#21120B',
          muted: '#130905',
        },
        line: {
          DEFAULT: 'rgba(255, 232, 214, 0.11)',
          strong: 'rgba(255, 232, 214, 0.2)',
        },
        accent: {
          DEFAULT: '#F95B1C',
          hover: '#FF7138',
          soft: '#FDBA74',
          muted: 'rgba(249, 91, 28, 0.14)',
        },
        brand: {
          50: '#FFF1EB',
          100: '#FFD9C7',
          200: '#FFB594',
          500: '#F95B1C',
          600: '#EA4D12',
          700: '#C83D0A',
        },
      },
      borderRadius: {
        card: '1rem',
        control: '0.75rem',
      },
      boxShadow: {
        'subtle': '0 1px 2px rgba(0, 0, 0, 0.4), inset 0 1px 0 rgba(255, 232, 214, 0.05)',
        'card': '0 12px 32px -12px rgba(0, 0, 0, 0.65), inset 0 1px 0 rgba(255, 232, 214, 0.07)',
        'float': '0 24px 60px -18px rgba(0, 0, 0, 0.8), inset 0 1px 0 rgba(255, 232, 214, 0.1)',
      },
      animation: {
        'marquee': 'marquee 44s linear infinite',
      },
      keyframes: {
        marquee: {
          '0%': { transform: 'translateX(0%)' },
          '100%': { transform: 'translateX(-50%)' },
        },
      },
    },
  },
  plugins: [],
};
