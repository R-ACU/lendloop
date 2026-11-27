/** Re-mounts on every navigation inside the app, so the new page fades in softly. */
export default function AppTemplate({ children }: { children: React.ReactNode }) {
  return <div className="page-in">{children}</div>;
}
