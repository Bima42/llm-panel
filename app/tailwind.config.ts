import type { Config } from 'tailwindcss'

export default {
  darkMode: ["class"],
  content: [
    "./src/**/*.{js,jsx,ts,tsx,html}"
  ],
  theme: {
    extend: {
      colors: {
        neutral: {
          '0': 'rgb(255, 255, 255)',
          '50': 'rgb(250, 250, 250)',
          '100': 'rgb(245, 245, 245)',
          '200': 'rgb(229, 229, 229)',
          '300': 'rgb(212, 212, 212)',
          '400': 'rgb(163, 163, 163)',
          '500': 'rgb(115, 115, 115)',
          '600': 'rgb(82, 82, 82)',
          '700': 'rgb(64, 64, 64)',
          '800': 'rgb(38, 38, 38)',
          '900': 'rgb(23, 23, 23)',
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