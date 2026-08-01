import { describe, it, expect } from 'vitest';
import { validateAddress } from './addressValidation.js';

describe('validateAddress', () => {
  it('accepts a legacy bitcoin address', () => {
    expect(validateAddress('bitcoin', '1A1zP1eP5QGefi2DMPTfTL5SLmv7DivfNa').valid).toBe(true);
  });

  it('accepts a bech32 bitcoin address', () => {
    expect(validateAddress('bitcoin', 'bc1qar0srrr7xfkvy5l643lydnw9re59gtzzwf5mdq').valid).toBe(true);
  });

  it('rejects an empty address', () => {
    expect(validateAddress('bitcoin', '').valid).toBe(false);
  });

  it('rejects a malformed address', () => {
    expect(validateAddress('bitcoin', 'not-an-address').valid).toBe(false);
  });

  it('rejects an unknown family', () => {
    expect(validateAddress('dogecoin', 'D8...').valid).toBe(false);
  });

  it('accepts an EVM address', () => {
    expect(validateAddress('evm', '0x1234567890123456789012345678901234567890').valid).toBe(true);
  });

  it('accepts a solana address', () => {
    expect(validateAddress('solana', '11111111111111111111111111111111').valid).toBe(true);
  });
});
