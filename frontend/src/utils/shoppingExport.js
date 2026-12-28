import { formatAmount } from './scaleAmount.js';

export function formatShoppingListAsText(items) {
  const openItems = (items || []).filter((item) => !item.checked);
  if (openItems.length === 0) {
    return 'Einkaufsliste (leer)';
  }
  const lines = openItems.map((item) => {
    const qty = formatAmount(item.amount);
    const unit = item.unit ? String(item.unit).trim() : '';
    const prefix = [qty, unit].filter(Boolean).join(' ');
    const note = typeof item.note === 'string' ? item.note.trim() : '';
    const hasQuantity = Boolean(prefix);
    const shouldAppendNote =
      Boolean(note) && (hasQuantity ? !note.startsWith('Benötigt:') : true);
    const noteSuffix = shouldAppendNote ? ` (${note})` : '';
    return `- ${prefix ? `${prefix} ` : ''}${item.name}${noteSuffix}`;
  });
  return `Einkaufsliste:\n${lines.join('\n')}`;
}
