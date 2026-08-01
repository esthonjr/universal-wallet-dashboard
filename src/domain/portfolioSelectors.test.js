import { describe, it, expect } from 'vitest';
import { normalizeWalletPortfolio } from './walletModel.js';
import {
  groupBalancesByConnection,
  groupBalancesByNetwork,
  groupBalancesByAsset,
  selectKnownPortfolioValue,
  selectUnpricedAssets,
  selectPortfolioDataState,
  summarizeGroups,
} from './portfolioSelectors.js';

const timestamp = '2026-07-31T12:00:00.000Z';

const portfolio = normalizeWalletPortfolio({
  connections: [
    { id: 'demo-orbit', adapterId: 'demo', walletId: 'orbit', walletName: 'Orbit Demo', kind: 'demo', status: 'demo', accounts: ['orbit-main'], connectedAt: timestamp },
    { id: 'demo-lantern', adapterId: 'demo', walletId: 'lantern', walletName: 'Lantern Demo', kind: 'demo', status: 'demo', accounts: ['lantern-main'], connectedAt: timestamp },
  ],
  accounts: [
    { id: 'orbit-main', connectionId: 'demo-orbit', address: 'demo:orbit-main', addressFormat: 'demo', label: 'Orbit main', networks: ['ethereum', 'base'] },
    { id: 'lantern-main', connectionId: 'demo-lantern', address: 'demo:lantern-main', addressFormat: 'demo', label: 'Lantern main', networks: ['base', 'solana'] },
  ],
  networks: [
    { id: 'ethereum', family: 'evm', chainId: '0x1', name: 'Ethereum', nativeAssetId: 'native' },
    { id: 'base', family: 'evm', chainId: '0x2105', name: 'Base', nativeAssetId: 'native' },
    { id: 'solana', family: 'solana', name: 'Solana', nativeAssetId: 'native' },
  ],
  balances: [
    { id: 'orbit-eth', connectionId: 'demo-orbit', accountId: 'orbit-main', networkId: 'ethereum', assetId: 'native', symbol: 'ETH', name: 'Ether', amountBaseUnits: '1250000000000000000', decimals: 18, fiatValue: 3125, balanceSource: 'demo-fixture', updatedAt: timestamp, status: 'demo' },
    { id: 'orbit-base-eth', connectionId: 'demo-orbit', accountId: 'orbit-main', networkId: 'base', assetId: 'native', symbol: 'ETH', name: 'Ether', amountBaseUnits: '200000000000000000', decimals: 18, fiatValue: 500, balanceSource: 'demo-fixture', updatedAt: timestamp, status: 'demo' },
    { id: 'lantern-usdc', connectionId: 'demo-lantern', accountId: 'lantern-main', networkId: 'base', assetId: 'usdc-base', symbol: 'USDC', name: 'USD Coin', amountBaseUnits: '180000000', decimals: 6, fiatValue: 180, balanceSource: 'demo-fixture', updatedAt: timestamp, status: 'demo' },
    { id: 'lantern-sol', connectionId: 'demo-lantern', accountId: 'lantern-main', networkId: 'solana', assetId: 'native', symbol: 'SOL', name: 'Solana', amountBaseUnits: '9000000000', decimals: 9, fiatValue: null, balanceSource: 'demo-fixture', updatedAt: timestamp, status: 'unavailable' },
  ],
});

describe('grouping selectors', () => {
  it('groups by connection', () => {
    expect(groupBalancesByConnection(portfolio).get('demo-orbit')).toHaveLength(2);
  });

  it('groups by network without merging ETH across chains', () => {
    const byNetwork = groupBalancesByNetwork(portfolio);
    expect(byNetwork.get('ethereum')).toHaveLength(1);
    expect(byNetwork.get('base')).toHaveLength(2);
  });

  it('keeps identical symbols on different networks as distinct asset groups', () => {
    const byAsset = groupBalancesByAsset(portfolio);
    expect(byAsset.has('ethereum:native')).toBe(true);
    expect(byAsset.has('base:native')).toBe(true);
    expect(byAsset.get('ethereum:native')).not.toBe(byAsset.get('base:native'));
  });
});

describe('value selectors', () => {
  it('sums only priced balances for the known total', () => {
    expect(selectKnownPortfolioValue(portfolio)).toBe(3125 + 500 + 180);
  });

  it('collects unpriced balances separately', () => {
    const unpriced = selectUnpricedAssets(portfolio);
    expect(unpriced).toHaveLength(1);
    expect(unpriced[0].symbol).toBe('SOL');
  });
});

describe('selectPortfolioDataState', () => {
  it('reports empty for no balances', () => {
    expect(selectPortfolioDataState({ balances: [] })).toBe('empty');
  });

  it('reports partial when statuses are mixed', () => {
    expect(selectPortfolioDataState(portfolio)).toBe('partial');
  });

  it('reports stale when every balance is stale', () => {
    const stale = { balances: portfolio.balances.map((b) => ({ ...b, status: 'stale' })) };
    expect(selectPortfolioDataState(stale)).toBe('stale');
  });

  it('reports error when every balance is unavailable', () => {
    const errored = { balances: portfolio.balances.map((b) => ({ ...b, status: 'unavailable' })) };
    expect(selectPortfolioDataState(errored)).toBe('error');
  });
});

describe('summarizeGroups', () => {
  it('sorts by known value and preserves unquoted counts', () => {
    const summaries = summarizeGroups(groupBalancesByConnection(portfolio));
    expect(summaries[0].key).toBe('demo-orbit');
    expect(summaries[0].knownValue).toBe(3625);
    const lantern = summaries.find((s) => s.key === 'demo-lantern');
    expect(lantern.unquotedCount).toBe(1);
  });
});
