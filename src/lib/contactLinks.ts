/** `mailto:` address of an e-mail address. */
export function mailHref(email: string): string {
  return `mailto:${email}`;
}

/** `tel:` address of a phone number written with spaces ("+90 541 821 3640"). */
export function telHref(phone: string): string {
  return `tel:${phone.replace(/\s+/g, "")}`;
}
