/**
 * The 10-digit Mexican number of a phone as people type it (review round 1): spaces, dashes and dots out, then the old and
 * international prefixes — «+52 1», «52», «044» / «045» (old mobile), «01» (old long distance), «1» (old mobile after 52). Null
 * when what is left is not 10 digits.
 */
export function mexicanPhone(phone: string | null | undefined): string | null {
  let digits = (phone ?? '').replace(/\D/g, '');
  if (digits.length === 13 && digits.startsWith('521')) digits = digits.slice(3);
  else if (digits.length === 12 && digits.startsWith('52')) digits = digits.slice(2);
  else if (digits.length === 13 && (digits.startsWith('044') || digits.startsWith('045'))) digits = digits.slice(3);
  else if (digits.length === 12 && digits.startsWith('01')) digits = digits.slice(2);
  else if (digits.length === 11 && digits.startsWith('1')) digits = digits.slice(1);
  return digits.length === 10 ? digits : null;
}

/**
 * `tel:` and WhatsApp links for a Mexican phone (audit R-21, PLAN D134; D127: only links, no WhatsApp integration): the
 * 10-digit number with the country code 52 (`tel:+52…`, `https://wa.me/52…`). Null when it is not a 10-digit Mexican number.
 */
export function phoneLinks(phone: string | null | undefined): { tel: string; whatsapp: string } | null {
  const national = mexicanPhone(phone);
  if (!national) return null;
  return { tel: `tel:+52${national}`, whatsapp: `https://wa.me/52${national}` };
}
