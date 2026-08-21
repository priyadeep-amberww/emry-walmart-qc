/**
 * Text normalization and string similarity helpers for QC comparisons.
 */

export function normalizeTitle(s: string): string {
  if (!s) return '';
  return s
    .toLowerCase()
    .replace(/[^\w\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function normalizeModelNumber(s: string): string {
  if (!s) return '';
  return s
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '')
    .trim();
}

export function normalizeUpcGtin(s: string): string {
  if (!s) return '';
  const digitsOnly = s.replace(/\D/g, '');
  if (!digitsOnly) return '';
  // Pad to GTIN-14 (14 digits)
  return digitsOnly.padStart(14, '0');
}

export function extractPackCountFromUOM(uom: string, defaultVal: number = 1): number {
  if (!uom) return defaultVal;
  const clean = uom.trim().toUpperCase();

  // Pattern: "BX/3", "PK/6", "CT/12", "CS/24", "PACK OF 4", "3PK", "4-PACK"
  const slashMatch = clean.match(/(?:BX|PK|CT|CS|EA|DZ|CA|BAG|SET|PACK)[\/\s-](\d+)/i);
  if (slashMatch) {
    const num = parseInt(slashMatch[1], 10);
    if (!isNaN(num) && num > 0) return num;
  }

  const prefixMatch = clean.match(/(\d+)[\s-]*(?:PK|PACK|COUNT|CT|PIECE|PC)/i);
  if (prefixMatch) {
    const num = parseInt(prefixMatch[1], 10);
    if (!isNaN(num) && num > 0) return num;
  }

  if (clean.includes('DZ') || clean.includes('DOZEN')) return 12;
  if (clean.includes('PR') || clean.includes('PAIR')) return 2;

  // Single digit in string
  const anyNumMatch = clean.match(/^(\d+)$/);
  if (anyNumMatch) {
    const num = parseInt(anyNumMatch[1], 10);
    if (!isNaN(num) && num > 0) return num;
  }

  return defaultVal;
}

/**
 * Calculates Levenshtein Distance between two strings.
 */
function levenshteinDistance(s1: string, s2: string): number {
  const m = s1.length;
  const n = s2.length;
  const dp: number[][] = Array.from({ length: m + 1 }, () => Array(n + 1).fill(0));

  for (let i = 0; i <= m; i++) dp[i][0] = i;
  for (let j = 0; j <= n; j++) dp[0][j] = j;

  for (let i = 1; i <= m; i++) {
    for (let j = 1; j <= n; j++) {
      if (s1[i - 1] === s2[j - 1]) {
        dp[i][j] = dp[i - 1][j - 1];
      } else {
        dp[i][j] = 1 + Math.min(dp[i - 1][j], dp[i][j - 1], dp[i - 1][j - 1]);
      }
    }
  }
  return dp[m][n];
}

/**
 * Levenshtein similarity ratio between 0.0 and 1.0.
 */
export function similarityRatio(s1: string, s2: string): number {
  if (s1 === s2) return 1.0;
  if (!s1 || !s2) return 0.0;
  const maxLen = Math.max(s1.length, s2.length);
  if (maxLen === 0) return 1.0;
  const dist = levenshteinDistance(s1, s2);
  return Math.max(0.0, 1.0 - dist / maxLen);
}

/**
 * Token sort ratio: Sorts words alphabetically and compares.
 */
export function tokenSortRatio(s1: string, s2: string): number {
  const w1 = s1.split(/\s+/).filter(Boolean).sort().join(' ');
  const w2 = s2.split(/\s+/).filter(Boolean).sort().join(' ');
  return similarityRatio(w1, w2);
}

/**
 * Token set ratio: Extracts common words and compares intersection with remaining.
 */
export function tokenSetRatio(s1: string, s2: string): number {
  const set1 = new Set(s1.split(/\s+/).filter(Boolean));
  const set2 = new Set(s2.split(/\s+/).filter(Boolean));

  const intersection = Array.from(set1).filter((w) => set2.has(w)).sort().join(' ');
  const diff1 = Array.from(set1).filter((w) => !set2.has(w)).sort().join(' ');
  const diff2 = Array.from(set2).filter((w) => !set1.has(w)).sort().join(' ');

  const s1Sorted = [intersection, diff1].filter(Boolean).join(' ');
  const s2Sorted = [intersection, diff2].filter(Boolean).join(' ');

  const r1 = similarityRatio(intersection, s1Sorted);
  const r2 = similarityRatio(intersection, s2Sorted);
  const r3 = similarityRatio(s1Sorted, s2Sorted);

  return Math.max(r1, r2, r3);
}
