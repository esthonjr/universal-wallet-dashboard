export const formatAddress = (address, lead = 6, tail = 4) => {
  if (typeof address !== 'string' || address.length <= lead + tail + 3) {
    return address;
  }
  return `${address.slice(0, lead)}…${address.slice(-tail)}`;
};

// Formats a base-unit integer string (bigint-safe) into a human amount
// without ever routing the raw quantity through a JS float.
export const formatAmount = (amountBaseUnits, decimals, maxFractionDigits = 6) => {
  const negative = amountBaseUnits.startsWith('-');
  const digits = (negative ? amountBaseUnits.slice(1) : amountBaseUnits).padStart(decimals + 1, '0');
  const wholePart = digits.slice(0, digits.length - decimals) || '0';
  let fractionPart = digits.slice(digits.length - decimals);
  fractionPart = fractionPart.slice(0, maxFractionDigits).replace(/0+$/, '');
  const value = fractionPart ? `${wholePart}.${fractionPart}` : wholePart;
  return negative ? `-${value}` : value;
};

const BRL_DEMO_RATE = 5.3; // static reference rate for the demo currency toggle, not a live feed

// eth_getBalance returns a hex-quantity wei string. Converted through BigInt so
// no precision is lost, and reported honestly as unavailable when missing.
export const formatNativeHexBalance = (hexWei, decimals = 18) => {
  if (typeof hexWei !== 'string' || !/^0x[0-9a-fA-F]+$/.test(hexWei)) {
    return 'unavailable';
  }
  return formatAmount(BigInt(hexWei).toString(), decimals);
};

export const convertKnownValue = (usdValue, currency) => (
  currency === 'BRL' ? usdValue * BRL_DEMO_RATE : usdValue
);

export const formatCurrency = (value, currency, { hide = false } = {}) => {
  if (hide) return '••••';
  return new Intl.NumberFormat(currency === 'BRL' ? 'pt-BR' : 'en-US', {
    style: 'currency',
    currency,
    maximumFractionDigits: 2,
  }).format(value);
};

export const formatTimestamp = (iso) => {
  try {
    return new Intl.DateTimeFormat('en-US', { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(iso));
  } catch {
    return iso;
  }
};
