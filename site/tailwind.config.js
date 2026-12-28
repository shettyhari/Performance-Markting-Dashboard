// Styles of the older articles (site/blog/*.html), compiled to /blog.css: npm run build:blogcss after editing their classes.
module.exports = {
  content: [__dirname + "/blog/*.html"],
  corePlugins: { preflight: false },   /* site.css stays in charge */
  theme: { extend: {
    colors: {
      linen: { DEFAULT: "#F1ECE3", canvas: "#F1ECE3", top: "#E8E1D5", card: "#DFD7C7", soft: "#F8F5F0" },
      navy: { DEFAULT: "#14213D", dark: "#0C1527", light: "#1F3158", soft: "#E8EBF2" },
      amber: { DEFAULT: "#FFB020", hover: "#E59A12", light: "#FFF4E0" },
      aubergine: { DEFAULT: "#14213D", dark: "#0C1527", light: "#1F3158" },
      marigold: { DEFAULT: "#FFB020", hover: "#E59A12", text: "#A8670A" },
      icesilver: { canvas: "#F1ECE3", top: "#E8E1D5", card: "#DFD7C7" },
    },
    fontFamily: { serif: ['"Playfair Display"', "Georgia", "serif"], sans: ["Inter", "system-ui", "sans-serif"] },
  } },
};
