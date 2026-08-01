// Bitcoin watch-only balance via mempool.space's public, key-less REST API.
// CORS was verified to allow browser requests (Access-Control-Allow-Origin: *).
// Only the public address is sent. No key, cookie, or wallet data is included.
import { validateAddress } from './addressValidation.js';

const MEMPOOL_BASE_URL = 'https://mempool.space/api';
export const bitcoinWatchProviderName = 'mempool.space';

export const fetchBitcoinWatchBalance = async (address, { timeoutMs = 8000, fetchImpl = fetch } = {}) => {
  const validation = validateAddress('bitcoin', address);
  if (!validation.valid) {
    return { ok: false, kind: 'invalid-address', message: validation.reason };
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const response = await fetchImpl(`${MEMPOOL_BASE_URL}/address/${validation.address}`, {
      signal: controller.signal,
    });

    if (response.status === 429) {
      return { ok: false, kind: 'rate-limited', message: 'mempool.space rate limit reached, try again shortly.' };
    }
    if (response.status === 404) {
      return { ok: false, kind: 'not-found', message: 'Address not found by the provider.' };
    }
    if (!response.ok) {
      return { ok: false, kind: 'http-error', message: `Provider responded with HTTP ${response.status}.` };
    }

    const data = await response.json();
    const funded = (data.chain_stats?.funded_txo_sum || 0) + (data.mempool_stats?.funded_txo_sum || 0);
    const spent = (data.chain_stats?.spent_txo_sum || 0) + (data.mempool_stats?.spent_txo_sum || 0);
    const satoshis = funded - spent;

    return {
      ok: true,
      address: validation.address,
      amountBaseUnits: String(satoshis),
      decimals: 8,
      symbol: 'BTC',
      provider: bitcoinWatchProviderName,
      requestedAt: new Date().toISOString(),
      sentData: { address: validation.address },
    };
  } catch (error) {
    if (error?.name === 'AbortError') {
      return { ok: false, kind: 'timeout', message: `No response from ${bitcoinWatchProviderName} within ${timeoutMs}ms.` };
    }
    return { ok: false, kind: 'network-error', message: error?.message || 'Network request failed.' };
  } finally {
    clearTimeout(timer);
  }
};
