/** Escape text for an XML element or attribute. */
export function esc(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

export function el(tag: string, content: string): string {
  return `<${tag}>${esc(content)}</${tag}>`;
}
