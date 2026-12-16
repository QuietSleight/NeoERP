/**
 * Money is held as integer paise (bigint) everywhere in code, so sums never
 * pick up floating-point rounding errors. The database stores NUMERIC(18,2).
 */
export type Paise = bigint;

const AMOUNT_RE = /^(-)?(\d+)(?:\.(\d{1,2}))?$/;

/** Parse a rupee string such as "1,23,456.5" or "-10" into paise. */
export function parseRupees(input: string): Paise {
  const cleaned = input.replace(/[,\s₹]/g, '');
  const m = AMOUNT_RE.exec(cleaned);
  if (!m) throw new Error(`Not a valid amount: "${input}"`);
  const [, sign, whole, frac = ''] = m;
  const paise = BigInt(whole!) * 100n + BigInt(frac.padEnd(2, '0'));
  return sign ? -paise : paise;
}

/** Plain decimal string with two places, e.g. 123450n -> "1234.50". */
export function toDecimalString(paise: Paise): string {
  const neg = paise < 0n;
  const abs = neg ? -paise : paise;
  const whole = abs / 100n;
  const frac = (abs % 100n).toString().padStart(2, '0');
  return `${neg ? '-' : ''}${whole}.${frac}`;
}

/** Indian digit grouping, e.g. 123456789n -> "12,34,567.89". */
export function formatINR(paise: Paise): string {
  const [intPart, frac] = toDecimalString(paise).split('.') as [string, string];
  const neg = intPart.startsWith('-');
  const digits = neg ? intPart.slice(1) : intPart;
  let grouped = digits;
  if (digits.length > 3) {
    const last3 = digits.slice(-3);
    const rest = digits.slice(0, -3).replace(/\B(?=(\d{2})+(?!\d))/g, ',');
    grouped = `${rest},${last3}`;
  }
  return `${neg ? '-' : ''}${grouped}.${frac}`;
}

export function sum(values: Iterable<Paise>): Paise {
  let total = 0n;
  for (const v of values) total += v;
  return total;
}
