/**
 * Clerk's sign-in form in LendLoop's look. Colours point at the app's CSS variables, so the
 * form follows light and dark mode without a second theme.
 */
export const clerkAppearance = {
  variables: {
    colorPrimary: "var(--acc)",
    colorPrimaryForeground: "var(--on-acc)",
    colorForeground: "var(--text)",
    colorMutedForeground: "var(--muted)",
    colorMuted: "var(--inner)",
    colorBackground: "var(--card)",
    colorInput: "var(--inner)",
    colorInputForeground: "var(--text)",
    colorDanger: "var(--red)",
    colorNeutral: "var(--text)",
    colorBorder: "var(--hover)",
    colorRing: "var(--acc)",
    colorModalBackdrop: "var(--overlay)",
    fontFamily: "var(--font-allo), ui-sans-serif, system-ui, sans-serif",
    borderRadius: "18px",
    fontSize: "15px",
  },
  elements: {
    rootBox: { width: "100%" },
    cardBox: { width: "100%", boxShadow: "none", border: "0", background: "transparent" },
    card: { boxShadow: "none", border: "0", background: "transparent", padding: "0" },
    header: { display: "none" },
    footer: { background: "transparent" },
    formButtonPrimary: { borderRadius: "999px", height: "50px", fontSize: "16px", fontWeight: 500, boxShadow: "none" },
    socialButtonsBlockButton: { borderRadius: "999px", height: "46px", background: "var(--card)" },
    formFieldInput: { height: "48px", borderRadius: "16px", border: "0", boxShadow: "none" },
  },
} as const;
