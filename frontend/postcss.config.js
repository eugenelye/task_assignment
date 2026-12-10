// PostCSS processes our CSS file during the build:
//  - tailwindcss: turns the @tailwind directives into real CSS
//  - autoprefixer: adds browser prefixes (-webkit- etc.) where still needed
export default {
  plugins: {
    tailwindcss: {},
    autoprefixer: {},
  },
};
