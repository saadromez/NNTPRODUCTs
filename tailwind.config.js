/** @type {import('tailwindcss').Config} */
module.exports = {
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  theme: {
    extend: {
      colors: {
        brand: {
          primary: '#6BA63B', // NNT Products Leaf Green
          secondary: '#44963D', // NNT Products Deep Leaf Green
          accent: '#88B850', // NNT Products Bright Leaf Green
          dark: '#1E251B', // NNT Products Charcoal Forest
          bg: '#F4F8F1',
          surface: '#FFFFFF',
        }
      },
      keyframes: {
        fadeIn: {
          '0%': { opacity: 0, transform: 'translateY(10px)' },
          '100%': { opacity: 1, transform: 'translateY(0)' },
        }
      },
      animation: {
        fadeIn: 'fadeIn 0.5s ease-out forwards',
      },
      fontFamily: {
        sans: ['Inter', 'system-ui', 'sans-serif'],
      }
    },
  },
  plugins: [],
}
