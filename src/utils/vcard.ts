// "Save Contact": builds a contact card (.vcf) that phones open straight into Contacts.

type ContactCard = {
  name: string;
  company?: string | null;
  phone?: string | null;
  whatsapp?: string | null;
  url: string;
};

// Commas, semicolons and backslashes have a special meaning inside a contact card.
function esc(value: string): string {
  return value.replace(/\\/g, "\\\\").replace(/([,;])/g, "\\$1").replace(/\r?\n/g, "\\n");
}

export function buildVCard({ name, company, phone, whatsapp, url }: ContactCard): string {
  const tel = (n?: string | null) => (n ? n.replace(/\s+/g, "") : "");
  const lines = [
    "BEGIN:VCARD",
    "VERSION:3.0",
    `FN:${esc(name)}`,
    `N:${esc(name)};;;;`,
    company ? `ORG:${esc(company)}` : "",
    phone ? `TEL;TYPE=CELL:${tel(phone)}` : "",
    whatsapp && tel(whatsapp) !== tel(phone) ? `TEL;TYPE=CELL,WhatsApp:${tel(whatsapp)}` : "",
    `URL:${url}`,
    "NOTE:Agent on RAPAVO",
    "END:VCARD",
  ];
  return lines.filter(Boolean).join("\r\n");
}

export function downloadVCard(card: ContactCard, fileName: string): void {
  const blob = new Blob([buildVCard(card)], { type: "text/vcard;charset=utf-8" });
  const link = document.createElement("a");
  link.href = URL.createObjectURL(blob);
  link.download = fileName;
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(link.href), 2000);
}