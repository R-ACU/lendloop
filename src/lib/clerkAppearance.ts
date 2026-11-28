/**
 * Clerk's sign-in form in LendLoop's look. Colours point at the app's CSS variables, so the
 * form follows light and dark mode without a second theme.
 */
export const clerkAppearance = {
  variables: {
    colorPrimary: "var(--lime)",
    colorPrimaryForeground: "var(--on-lime)",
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
    borderRadius: "20px",
    fontSize: "15px",
  },
  options: {
    // The orange "Development mode" strip of Clerk dev instances does not belong in the brand.
    unsafe_disableDevelopmentModeWarnings: true,
  },
  elements: {
    rootBox: { width: "100%" },
    // Clerk's card box clips overflow. The focus ring sits outside the field, so the card
    // keeps a few pixels of padding and the box lets it show instead of cutting it off.
    cardBox: { width: "100%", boxShadow: "none", border: "0", background: "transparent", overflow: "visible" },
    card: { boxShadow: "none", border: "0", background: "transparent", padding: "6px", gap: "22px" },
    header: { display: "none" },
    footer: { background: "transparent" },
    formButtonPrimary: { borderRadius: "999px", height: "56px", fontSize: "16px", fontWeight: 600, boxShadow: "none" },
    socialButtonsBlockButton: { borderRadius: "999px", height: "56px", fontSize: "16px", background: "var(--card)" },
    formFieldLabel: { fontSize: "14px", fontWeight: 500, color: "var(--muted)", marginBottom: "4px", paddingInline: "22px" },
    // Same height and shape as the buttons, text centred with room on both sides.
    formFieldInput: {
      // Clerk sets its own height on the input, so the size comes from min-height and padding.
      minHeight: "56px",
      paddingBlock: "16px",
      borderRadius: "999px",
      border: "0",
      boxShadow: "none",
      paddingInline: "22px",
      fontSize: "16px",
      "&:focus": { boxShadow: "0 0 0 3px var(--acc)" },
    },
  },
} as const;
