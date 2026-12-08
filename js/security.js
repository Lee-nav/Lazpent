const SAFE_PROTOCOLS = new Set(['https:', 'http:']);
const SLUG_PATTERN = /^[a-z0-9-]+$/;

function hasValidDetailedSpecs(specs) {
  return specs === undefined || (
    Array.isArray(specs) &&
    specs.length > 0 &&
    specs.every((group) =>
      group &&
      typeof group.category === 'string' &&
      group.category.trim().length > 0 &&
      Array.isArray(group.rows) &&
      group.rows.length > 0 &&
      group.rows.every((row) =>
        Array.isArray(row) &&
        row.length === 2 &&
        row.every((value) => typeof value === 'string' && value.trim().length > 0)
      )
    )
  );
}

export function sanitizeOutboundUrl(rawUrl, fallback = '#') {
  if (typeof rawUrl !== 'string') return fallback;
  const trimmed = rawUrl.trim();
  if (!trimmed || trimmed.startsWith('//')) return fallback;

  if (trimmed.startsWith('./') || (trimmed.startsWith('/') && !trimmed.startsWith('//'))) {
    return trimmed;
  }

  try {
    const parsed = new URL(trimmed);
    return SAFE_PROTOCOLS.has(parsed.protocol) ? parsed.href : fallback;
  } catch {
    return fallback;
  }
}

export function isValidLaptopRecord(item) {
  return Boolean(
    item &&
    typeof item.id === 'string' &&
    SLUG_PATTERN.test(item.id) &&
    Number.isInteger(item.releaseYear) &&
    item.releaseYear >= 2000 &&
    item.releaseYear <= 2100 &&
    ['brand', 'model', 'category', 'cpu', 'gpu', 'ram', 'storage', 'display', 'resolution', 'battery', 'weight', 'os']
      .every((field) => typeof item[field] === 'string' && item[field].length > 0) &&
    typeof item.sourceName === 'string' &&
    item.sourceName.trim().length > 0 &&
    typeof item.sourceUrl === 'string' &&
    item.sourceUrl.startsWith('https://') &&
    sanitizeOutboundUrl(item.sourceUrl, '') === item.sourceUrl &&
    hasValidDetailedSpecs(item.detailedSpecs)
  );
}
