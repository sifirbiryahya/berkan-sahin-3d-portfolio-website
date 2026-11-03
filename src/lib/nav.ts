/**
 * True when `pathname` is the page `href` or one of its subpages, e.g. `/paylasimlar/slug`
 * belongs to `/paylasimlar`. The square (`/`) only matches itself.
 */
export function isActivePath(pathname: string, href: string): boolean {
  if (href === "/") return pathname === "/";
  return pathname === href || pathname.startsWith(`${href}/`);
}
