import type { Config } from 'tailwindcss'
import { fontFamily } from 'tailwindcss/defaultTheme'

export default {
  darkMode: ["class"],
  content: [
    "./src/**/*.{js,jsx,ts,tsx,html}"
  ],
  theme: {
    extend: {
      colors: {
        /* --- Custom Chat Color --- */
        'chat-background': 'rgb(var(--chat-background))',

        /* --- Original Colors --- */
        border: 'rgb(var(--border))',
        background: 'rgb(var(--background))',
        foreground: 'rgb(var(--foreground))',
        ring: 'rgb(var(--ring))',
        card: {
          DEFAULT: 'rgb(var(--card))',
          foreground: 'rgb(var(--card-foreground))',
        },
        secondary: {
          DEFAULT: 'rgb(var(--secondary))',
          hover: 'rgb(var(--secondary-hover))',
          foreground: 'rgb(var(--secondary-foreground))',
        },
        destructive: {
          DEFAULT: 'rgb(var(--destructive))',
          hover: 'rgb(var(--destructive-hover))',
          foreground: 'rgb(var(--destructive-foreground))',
        },
        muted: {
          DEFAULT: 'rgb(var(--muted))',
          foreground: 'rgb(var(--muted-foreground))',
        },
        accent: {
          DEFAULT: 'rgb(var(--accent))',
          foreground: 'rgb(var(--accent-foreground))',
        },
        neutral: {
          '0': 'rgb(var(--neutral-0))',
          '50': 'rgb(var(--neutral-50))',
          '100': 'rgb(var(--neutral-100))',
          '200': 'rgb(var(--neutral-200))',
          '300': 'rgb(var(--neutral-300))',
          '400': 'rgb(var(--neutral-400))',
          '500': 'rgb(var(--neutral-500))',
          '600': 'rgb(var(--neutral-600))',
          '700': 'rgb(var(--neutral-700))',
          '800': 'rgb(var(--neutral-800))',
          '900': 'rgb(var(--neutral-900))',
        }
      },
      fontSize: {
        'xs': '0.75rem',      // 12px
        'sm': '0.875rem',     // 14px
        'base': '1rem',       // 16px
        'lg': '1.125rem',     // 18px
      },
      borderRadius: {
        'sm': '0.25rem',      // 4px
        'md': '0.375rem',     // 6px
        'lg': '0.5rem',       // 8px
        'full': '9999px'
      },
      keyframes: {
        'fade-in': {
          '0%': { opacity: '0' },
          '100%': { opacity: '1' }
        },
        'fade-out': {
          '0%': { opacity: '1' },
          '100%': { opacity: '0' }
        },
        'zoom-in': {
          '0%': { transform: 'scale(0.95)' },
          '100%': { transform: 'scale(1)' }
        },
        'zoom-out': {
          '0%': { transform: 'scale(1)' },
          '100%': { transform: 'scale(0.95)' }
        },
        'slide-in-from-top': {
          '0%': { transform: 'translateY(-2px)' },
          '100%': { transform: 'translateY(0)' }
        },
        'slide-in-from-bottom': {
          '0%': { transform: 'translateY(2px)' },
          '100%': { transform: 'translateY(0)' }
        },
        'slide-in-from-left': {
          '0%': { transform: 'translateX(-2px)' },
          '100%': { transform: 'translateX(0)' }
        },
        'slide-in-from-right': {
          '0%': { transform: 'translateX(2px)' },
          '100%': { transform: 'translateX(0)' }
        }
      },
      animation: {
        'spin': 'spin 1s linear infinite',
        'in': 'fade-in 0.2s ease-out, zoom-in 0.2s ease-out',
        'out': 'fade-out 0.2s ease-out, zoom-out 0.2s ease-out',
        'fade-in': 'fade-in 0.2s ease-out',
        'fade-out': 'fade-out 0.2s ease-out',
        'zoom-in': 'zoom-in 0.2s ease-out',
        'zoom-out': 'zoom-out 0.2s ease-out',
      }
    },
  },
  plugins: [
    require("tailwindcss-animate"),
  ],
} satisfies Config