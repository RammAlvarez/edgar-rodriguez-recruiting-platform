/**
 * `tel:` and WhatsApp links for a Mexican phone (audit R-21, PLAN D134; D127: only links, no WhatsApp integration). Ten digits
 * get the country code 52; anything else that has 10 to 13 digits is used as typed. Null when the value is no phone.
 */
export function phoneLinks(phone: string | null | undefined): { tel: string; whatsapp: string } | null {
  const digits = (phone ?? '').replace(/\D/g, '');
  if (digits.length < 10 || digits.length > 13) return null;
  const international = digits.length === 10 ? `52${digits}` : digits;
  return { tel: `tel:+${international}`, whatsapp: `https://wa.me/${international}` };
}
