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
        ink: 'var(--text-primary)',
        canvas: 'var(--bg-canvas)',
        surface: {
          DEFAULT: 'var(--bg-surface)',
          elevated: 'var(--bg-surface-elevated)',
          muted: 'var(--bg-surface)',
        },
        line: {
          DEFAULT: 'var(--border-subtle)',
          strong: 'var(--border-strong)',
        },
        accent: {
          DEFAULT: 'var(--accent)',
          hover: 'var(--accent-hover)',
          soft: 'var(--accent-soft)',
          muted: 'var(--surface-hover)',
        },
        selected: 'var(--accent-soft)',
        background: 'var(--background)',
        foreground: 'var(--foreground)',
        card: {
          DEFAULT: 'var(--card)',
          foreground: 'var(--card-foreground)',
        },
        popover: {
          DEFAULT: 'var(--popover)',
          foreground: 'var(--popover-foreground)',
        },
        primary: {
          DEFAULT: 'var(--primary)',
          foreground: 'var(--primary-foreground)',
        },
        secondary: {
          DEFAULT: 'var(--secondary)',
          foreground: 'var(--secondary-foreground)',
        },
        muted: {
          DEFAULT: 'var(--muted)',
          foreground: 'var(--muted-foreground)',
        },
        destructive: {
          DEFAULT: 'var(--destructive)',
          foreground: 'var(--destructive-foreground)',
        },
        border: 'var(--border)',
        input: 'var(--input)',
        ring: 'var(--ring)',
        danger: {
          DEFAULT: 'var(--status-danger)',
          soft: 'var(--status-danger-bg)',
        },
        warning: {
          DEFAULT: 'var(--status-warning)',
          soft: 'var(--status-warning-bg)',
        },
      },
      borderRadius: {
        card: '10px',
        control: '10px',
        badge: '6px',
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
