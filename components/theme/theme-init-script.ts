import { THEME_STORAGE_KEY } from "./theme-constants";

/**
 * Runs as a raw inline <script>, first thing in <body>, before React
 * hydrates or anything paints — the standard no-flash pattern. Server HTML
 * always renders dark (no data-theme attribute); this corrects the DOM to
 * "light" synchronously if that's what's stored, so there's never a frame
 * of the wrong theme. React never asserts an opinion about this attribute
 * (it's set outside React's render), so there's no hydration mismatch.
 */
export const themeInitScript = `(function(){try{if(localStorage.getItem(${JSON.stringify(
  THEME_STORAGE_KEY,
)})==="light"){document.documentElement.setAttribute("data-theme","light")}}catch(e){}})();`;
