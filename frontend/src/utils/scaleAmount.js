export function scaleAmount(amount, baseServings, targetServings) {
  if (amount === null || amount === undefined || Number.isNaN(Number(amount))) {
    return null;
  }
  const base = Number(baseServings) > 0 ? Number(baseServings) : 1;
  const target = Number(targetServings) > 0 ? Number(targetServings) : base;
  const raw = Number(amount) * (target / base);
  const rounded = Math.round(raw * 100) / 100;
  return rounded;
}

export function formatAmount(amount) {
  if (amount === null || amount === undefined || Number.isNaN(Number(amount))) {
    return '';
  }
  const num = Math.round(Number(amount) * 100) / 100;
  if (Number.isInteger(num)) {
    return String(num);
  }
  return num.toFixed(2).replace(/\.?0+$/, '').replace('.', ',');
}

export function formatIngredientQuantity(amount, unit) {
  const formatted = formatAmount(amount);
  const cleanUnit = unit ? String(unit).trim() : '';
  if (formatted && cleanUnit) {
    return `${formatted} ${cleanUnit}`;
  }
  if (formatted) {
    return formatted;
  }
  return cleanUnit;
}
