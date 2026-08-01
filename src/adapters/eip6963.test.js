import { describe, it, expect, vi, afterEach } from 'vitest';
import {
  startEip6963Discovery,
  detectLegacyProvider,
  connectProvider,
  readAuthorizedAccounts,
  subscribeToProviderEvents,
} from './eip6963.js';

const announce = (detail) => window.dispatchEvent(new CustomEvent('eip6963:announceProvider', { detail }));

afterEach(() => {
  delete window.ethereum;
});

describe('startEip6963Discovery', () => {
  it('reports multiple distinct providers', () => {
    const seen = [];
    const cleanup = startEip6963Discovery((detail) => seen.push(detail.info.name));

    announce({ info: { uuid: 'a', name: 'Alpha Wallet' }, provider: {} });
    announce({ info: { uuid: 'b', name: 'Beta Wallet' }, provider: {} });

    expect(seen).toEqual(['Alpha Wallet', 'Beta Wallet']);
    cleanup();
  });

  it('ignores duplicate announcements for the same uuid', () => {
    const seen = [];
    const cleanup = startEip6963Discovery((detail) => seen.push(detail.info.name));

    announce({ info: { uuid: 'a', name: 'Alpha Wallet' }, provider: {} });
    announce({ info: { uuid: 'a', name: 'Alpha Wallet' }, provider: {} });

    expect(seen).toEqual(['Alpha Wallet']);
    cleanup();
  });

  it('stops receiving announcements after cleanup', () => {
    const seen = [];
    const cleanup = startEip6963Discovery((detail) => seen.push(detail.info.name));
    cleanup();
    announce({ info: { uuid: 'c', name: 'Gamma Wallet' }, provider: {} });
    expect(seen).toEqual([]);
  });
});

describe('detectLegacyProvider', () => {
  it('returns null when window.ethereum is absent', () => {
    expect(detectLegacyProvider()).toBeNull();
  });

  it('detects a legacy injected provider', () => {
    window.ethereum = { isMetaMask: true, request: vi.fn() };
    const detail = detectLegacyProvider();
    expect(detail.legacy).toBe(true);
    expect(detail.info.name).toMatch(/MetaMask/);
  });
});

describe('connectProvider', () => {
  it('calls eth_requestAccounts, not a passive method', async () => {
    const request = vi.fn().mockResolvedValue(['0xabc']);
    const accounts = await connectProvider({ provider: { request } });
    expect(request).toHaveBeenCalledWith({ method: 'eth_requestAccounts' });
    expect(accounts).toEqual(['0xabc']);
  });
});

describe('readAuthorizedAccounts', () => {
  it('never throws on rejection and returns an empty array', async () => {
    const request = vi.fn().mockRejectedValue(new Error('refused'));
    await expect(readAuthorizedAccounts({ provider: { request } })).resolves.toEqual([]);
  });
});

describe('subscribeToProviderEvents', () => {
  it('registers and fully removes both listeners on cleanup', () => {
    const on = vi.fn();
    const removeListener = vi.fn();
    const cleanup = subscribeToProviderEvents({ provider: { on, removeListener } }, {
      onAccountsChanged: () => {},
      onChainChanged: () => {},
    });
    expect(on).toHaveBeenCalledWith('accountsChanged', expect.any(Function));
    expect(on).toHaveBeenCalledWith('chainChanged', expect.any(Function));

    cleanup();
    expect(removeListener).toHaveBeenCalledWith('accountsChanged', expect.any(Function));
    expect(removeListener).toHaveBeenCalledWith('chainChanged', expect.any(Function));
  });
});
