/** App URL for a privately stored file; served by /files after the owner check. */
export function fileUrl(pathname: string): string {
  return `/files/${pathname.split("/").map(encodeURIComponent).join("/")}`;
}

/** Link to an attachment: opens inline, or saves it with `download`. Also what's kept offline. */
export function attachmentHref(url: string, fileName: string, download = false): string {
  return `${url}?name=${encodeURIComponent(fileName)}${download ? "&download=1" : ""}`;
}
