/** Light is the default; the choice is stored per browser. */
export type Mode = "light" | "dark";
export const MODE_KEY = "lendloop-mode";

/**
 * Head script: sets the dark class before the first paint. A constant string with no
 * request data in it, so it can be inlined safely.
 */
export function modeScript(): string {
  return `try{if(window.localStorage.getItem(${JSON.stringify(MODE_KEY)})==="dark")document.documentElement.classList.add("dark")}catch(e){}`;
}
