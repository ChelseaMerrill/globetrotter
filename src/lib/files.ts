/** App URL for a privately stored file; served by /files after the owner check. */
export function fileUrl(pathname: string): string {
  return `/files/${pathname.split("/").map(encodeURIComponent).join("/")}`;
}
