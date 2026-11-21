/** @type {import('tailwindcss').Config} */
export default {
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  theme: {
    extend: {
      colors: {
        brand: {
          primary: '#BA3E28', // Warm terracotta red
          deep: '#182B49',    // Deep indigo navy
          light: '#F7F3EC',   // Warm cream
          accent: '#D49A1A',  // Ochre gold
          gold: '#D49A1A',
          teal: '#4D8274',    // Heritage teal
        }
      },
      fontFamily: {
        sans: ['Poppins', 'Inter', 'system-ui', 'sans-serif'],
      },
      boxShadow: {
        'soft': '0 4px 20px -2px rgba(11, 42, 111, 0.08)',
        'card': '0 2px 12px rgba(0, 0, 0, 0.06)',
        'float': '0 10px 30px rgba(29, 78, 216, 0.18)',
      },
      borderRadius: {
        '2xl': '16px',
        '3xl': '24px',
      }
    },
  },
  plugins: [],
}
