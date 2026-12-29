import { formatAmount } from './scaleAmount.js';

const PRIVATE_IPV4_RANGES = [
  (a) => a === 0,
  (a) => a === 10,
  (a, b) => a === 100 && b >= 64 && b <= 127,
  (a) => a === 127,
  (a, b) => a === 169 && b === 254,
  (a, b) => a === 172 && b >= 16 && b <= 31,
  (a, b) => a === 192 && b === 168,
];

function isLocalOrPrivateIpv4(hostname) {
  const match = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(hostname);
  if (!match) return false;
  const octets = match.slice(1).map(Number);
  if (octets.some((n) => !Number.isInteger(n) || n < 0 || n > 255)) {
    return true;
  }
  const [a, b] = octets;
  return PRIVATE_IPV4_RANGES.some((check) => check(a, b));
}

function isLocalOrPrivateIpv6(hostname) {
  const normalized = hostname.replace(/^\[|\]$/g, '').toLowerCase();
  if (!normalized.includes(':')) return false;
  if (normalized === '::1' || normalized === '::' || normalized === '0:0:0:0:0:0:0:1') {
    return true;
  }
  if (/^fe[89ab][0-9a-f]:/i.test(normalized)) {
    return true;
  }
  if (/^f[cd][0-9a-f]{2}:/i.test(normalized)) {
    return true;
  }
  const mappedIpv4 = normalized.match(/^::ffff:(\d+\.\d+\.\d+\.\d+)$/i);
  if (mappedIpv4 && isLocalOrPrivateIpv4(mappedIpv4[1])) {
    return true;
  }
  const mappedHexIpv4 = normalized.match(/^::ffff:([0-9a-f]{1,4}):([0-9a-f]{1,4})$/i);
  if (mappedHexIpv4) {
    const hi = parseInt(mappedHexIpv4[1], 16);
    const lo = parseInt(mappedHexIpv4[2], 16);
    const dotted = `${hi >> 8}.${hi & 255}.${lo >> 8}.${lo & 255}`;
    if (isLocalOrPrivateIpv4(dotted)) {
      return true;
    }
  }
  return false;
}

export function buildBringDeeplink(exportUrl) {
  const url = typeof exportUrl === 'string' ? exportUrl.trim() : '';
  return `https://api.getbring.com/rest/bringrecipes/deeplink?url=${encodeURIComponent(
    url
  )}&source=web&baseQuantity=1&requestedQuantity=1`;
}

export function isPubliclyReachableOrigin(origin) {
  if (typeof origin !== 'string' || !origin.trim()) {
    return false;
  }
  let parsed;
  try {
    parsed = new URL(origin.trim());
  } catch {
    return false;
  }

  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    return false;
  }

  const rawHostname = parsed.hostname.replace(/^\[|\]$/g, '').replace(/\.$/, '').toLowerCase();
  if (!rawHostname) {
    return false;
  }

  if (
    rawHostname === 'localhost' ||
    rawHostname.endsWith('.localhost') ||
    rawHostname.endsWith('.local') ||
    rawHostname.endsWith('.internal') ||
    rawHostname.endsWith('.localdomain')
  ) {
    return false;
  }

  if (isLocalOrPrivateIpv6(rawHostname)) {
    return false;
  }

  if (/^\d{1,3}(\.\d{1,3}){3}$/.test(rawHostname)) {
    return !isLocalOrPrivateIpv4(rawHostname);
  }

  if (!rawHostname.includes(':') && !rawHostname.includes('.')) {
    return false;
  }

  return true;
}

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
