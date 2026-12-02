/**
 * An address as shown on screen: the first and last character of the part before the @, the rest hidden, and the
 * domain kept ("sampath12082@gmail.com" becomes "s***2@gmail.com"). A screenshot of the page does not give the address away.
 */
export function maskEmail(email: string): string {
  const at = email.lastIndexOf('@');
  if (at < 1) return `${email.charAt(0)}***`;
  const local = email.slice(0, at);
  const domain = email.slice(at);
  return local.length <= 2 ? `${local.charAt(0)}***${domain}` : `${local.charAt(0)}***${local.charAt(local.length - 1)}${domain}`;
}
