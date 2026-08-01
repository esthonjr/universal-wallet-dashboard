// Address format validation per network family. Intentionally not a single
// universal regex: each family has distinct, well-known address shapes.
export const addressValidators = {
  bitcoin: (address) => /^(bc1[a-z0-9]{25,59}|[13][a-km-zA-HJ-NP-Z1-9]{25,34})$/.test(address),
  litecoin: (address) => /^(ltc1[a-z0-9]{25,59}|[LM3][a-km-zA-HJ-NP-Z1-9]{25,34})$/.test(address),
  bsv: (address) => /^[1][a-km-zA-HJ-NP-Z1-9]{25,34}$/.test(address),
  solana: (address) => /^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(address),
  evm: (address) => /^0x[0-9a-fA-F]{40}$/.test(address),
};

export const supportedWatchFamilies = Object.keys(addressValidators);

export const validateAddress = (family, address) => {
  const validator = addressValidators[family];
  if (!validator) {
    return { valid: false, reason: `Unknown address family: ${family}` };
  }
  if (typeof address !== 'string' || !address.trim()) {
    return { valid: false, reason: 'Address is required' };
  }
  const trimmed = address.trim();
  if (!validator(trimmed)) {
    return { valid: false, reason: `Address does not look like a valid ${family} address` };
  }
  return { valid: true, address: trimmed };
};
