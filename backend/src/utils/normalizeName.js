/**
 * Collapses multiple spaces, trims, applies Unicode NFC normalization,
 * and lowercases a person's name so both English ("Ram" vs "ram ")
 * and Devanagari names deduplicate and search reliably.
 */
function normalizeName(name) {
  if (typeof name !== 'string') return '';
  return name.normalize('NFC').trim().replace(/\s+/g, ' ').toLowerCase();
}

/**
 * Cleans display name by normalizing Unicode NFC, trimming, and collapsing internal spaces.
 */
function cleanDisplayName(name) {
  if (typeof name !== 'string') return '';
  return name.normalize('NFC').trim().replace(/\s+/g, ' ');
}

module.exports = { normalizeName, cleanDisplayName };
