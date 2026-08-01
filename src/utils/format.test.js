import { describe, it, expect } from 'vitest';
import { formatAddress, formatAmount, convertKnownValue } from './format.js';

describe('formatAddress', () => {
  it('truncates a long address', () => {
    expect(formatAddress('0x1234567890abcdef1234567890abcdef12345678')).toBe('0x1234…5678');
  });
});

describe('formatAmount', () => {
  it('formats base units into a decimal string without float rounding', () => {
    expect(formatAmount('1250000000000000000', 18)).toBe('1.25');
  });

  it('formats a zero-decimal integer amount', () => {
    expect(formatAmount('4000', 0)).toBe('4000');
  });

  it('trims trailing zeros in the fraction', () => {
    expect(formatAmount('100000000', 8)).toBe('1');
  });
});

describe('convertKnownValue', () => {
  it('passes USD through unchanged', () => {
    expect(convertKnownValue(100, 'USD')).toBe(100);
  });

  it('applies the static BRL demo rate', () => {
    expect(convertKnownValue(100, 'BRL')).toBeCloseTo(530);
  });
});
