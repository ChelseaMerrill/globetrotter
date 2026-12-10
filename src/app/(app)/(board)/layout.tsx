import { AppHeader } from "../app-header";

/** Home and year views (F2–F5) under the app header. */
export default function BoardLayout({ children }: LayoutProps<"/">) {
  return (
    <>
      <AppHeader />
      {children}
    </>
  );
}
