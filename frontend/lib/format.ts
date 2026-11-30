const inrWhole = new Intl.NumberFormat('en-IN', {
  style: 'currency',
  currency: 'INR',
  maximumFractionDigits: 0,
});

const inrDecimal = new Intl.NumberFormat('en-IN', {
  style: 'currency',
  currency: 'INR',
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

const numFmt = new Intl.NumberFormat('en-IN');

/** INR currency formatting — whole rupees for values >= 1000, 2 decimals below. */
export function formatINR(value: number): string {
  if (value === null || value === undefined || Number.isNaN(value)) return '—';
  return Math.abs(value) >= 1000 ? inrWhole.format(value) : inrDecimal.format(value);
}

export function formatNumber(value: number): string {
  if (value === null || value === undefined || Number.isNaN(value)) return '—';
  return numFmt.format(value);
}

export function formatPct(value: number, digits = 2): string {
  if (value === null || value === undefined || Number.isNaN(value)) return '—';
  return `${value.toFixed(digits)}%`;
}

export function formatRoas(value: number): string {
  if (value === null || value === undefined || Number.isNaN(value)) return '—';
  return `${value.toFixed(2)}x`;
}

/** Compact axis label for large INR values (₹1.2L, ₹3.4Cr). */
export function formatCompactINR(value: number): string {
  const abs = Math.abs(value);
  if (abs >= 1e7) return `₹${(value / 1e7).toFixed(1)}Cr`;
  if (abs >= 1e5) return `₹${(value / 1e5).toFixed(1)}L`;
  if (abs >= 1e3) return `₹${(value / 1e3).toFixed(1)}k`;
  return `₹${value.toFixed(0)}`;
}
