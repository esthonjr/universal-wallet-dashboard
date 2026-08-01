import { describe, it, expect, vi } from 'vitest';
import { fetchBitcoinWatchBalance } from './watchOnlyBitcoin.js';

const okResponse = (body) => ({ ok: true, status: 200, json: async () => body });

describe('fetchBitcoinWatchBalance', () => {
  it('rejects a malformed address without calling fetch', async () => {
    const fetchImpl = vi.fn();
    const result = await fetchBitcoinWatchBalance('not-an-address', { fetchImpl });
    expect(result.ok).toBe(false);
    expect(result.kind).toBe('invalid-address');
    expect(fetchImpl).not.toHaveBeenCalled();
  });

  it('computes balance from funded/spent stats and reports what was sent', async () => {
    const fetchImpl = vi.fn().mockResolvedValue(okResponse({
      chain_stats: { funded_txo_sum: 5000, spent_txo_sum: 1000 },
      mempool_stats: { funded_txo_sum: 0, spent_txo_sum: 0 },
    }));
    const result = await fetchBitcoinWatchBalance('1A1zP1eP5QGefi2DMPTfTL5SLmv7DivfNa', { fetchImpl });
    expect(result.ok).toBe(true);
    expect(result.amountBaseUnits).toBe('4000');
    expect(result.provider).toBe('mempool.space');
    expect(result.sentData).toEqual({ address: '1A1zP1eP5QGefi2DMPTfTL5SLmv7DivfNa' });
  });

  it('reports rate limiting honestly instead of fabricating a balance', async () => {
    const fetchImpl = vi.fn().mockResolvedValue({ ok: false, status: 429, json: async () => ({}) });
    const result = await fetchBitcoinWatchBalance('1A1zP1eP5QGefi2DMPTfTL5SLmv7DivfNa', { fetchImpl });
    expect(result.ok).toBe(false);
    expect(result.kind).toBe('rate-limited');
  });

  it('reports a timeout instead of hanging or fabricating data', async () => {
    const fetchImpl = vi.fn(() => new Promise((_, reject) => {
      setTimeout(() => reject(Object.assign(new Error('aborted'), { name: 'AbortError' })), 5);
    }));
    const result = await fetchBitcoinWatchBalance('1A1zP1eP5QGefi2DMPTfTL5SLmv7DivfNa', { fetchImpl, timeoutMs: 1 });
    expect(result.ok).toBe(false);
    expect(result.kind).toBe('timeout');
  });

  it('reports network failures without throwing', async () => {
    const fetchImpl = vi.fn().mockRejectedValue(new Error('DNS failure'));
    const result = await fetchBitcoinWatchBalance('1A1zP1eP5QGefi2DMPTfTL5SLmv7DivfNa', { fetchImpl });
    expect(result.ok).toBe(false);
    expect(result.kind).toBe('network-error');
  });
});
