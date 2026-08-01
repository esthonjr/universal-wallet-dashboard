import { describe, it, expect } from 'vitest';
import {
  normalizeWalletConnection,
  normalizeWalletAccount,
  normalizeNetwork,
  normalizeAssetBalance,
  normalizeWalletPortfolio,
  mergePortfolios,
} from './walletModel.js';

const baseConnection = {
  id: 'c1', adapterId: 'demo', walletId: 'orbit', walletName: 'Orbit', kind: 'demo',
  status: 'demo', accounts: ['a1'], connectedAt: '2026-01-01T00:00:00.000Z',
};
const baseAccount = {
  id: 'a1', connectionId: 'c1', address: 'demo:a1', addressFormat: 'demo', label: '', networks: ['n1'],
};
const baseNetwork = { id: 'n1', family: 'evm', chainId: '0x1', name: 'Ethereum', nativeAssetId: 'native' };
const baseBalance = {
  id: 'b1', connectionId: 'c1', accountId: 'a1', networkId: 'n1', assetId: 'native',
  symbol: 'ETH', name: 'Ether', amountBaseUnits: '1000000000000000000', decimals: 18,
  fiatValue: 2500, balanceSource: 'demo-fixture', updatedAt: '2026-01-01T00:00:00.000Z', status: 'demo',
};

describe('normalizeWalletConnection', () => {
  it('accepts a valid connection', () => {
    expect(normalizeWalletConnection(baseConnection).kind).toBe('demo');
  });

  it('rejects unsupported kind', () => {
    expect(() => normalizeWalletConnection({ ...baseConnection, kind: 'magic' })).toThrow(/Unsupported connection kind/);
  });

  it('requires non-empty id', () => {
    expect(() => normalizeWalletConnection({ ...baseConnection, id: '' })).toThrow(/required/);
  });
});

describe('normalizeWalletAccount', () => {
  it('trims label and copies networks', () => {
    const account = normalizeWalletAccount({ ...baseAccount, label: '  Main  ' });
    expect(account.label).toBe('Main');
    expect(account.networks).toEqual(['n1']);
  });
});

describe('normalizeNetwork', () => {
  it('rejects unsupported family', () => {
    expect(() => normalizeNetwork({ ...baseNetwork, family: 'nope' })).toThrow(/Unsupported network family/);
  });

  it('stringifies chainId', () => {
    expect(normalizeNetwork({ ...baseNetwork, chainId: 1 }).chainId).toBe('1');
  });
});

describe('normalizeAssetBalance', () => {
  it('rejects non-integer amountBaseUnits', () => {
    expect(() => normalizeAssetBalance({ ...baseBalance, amountBaseUnits: '1.5' })).toThrow(/base-unit integer/);
  });

  it('accepts bigint amountBaseUnits', () => {
    expect(normalizeAssetBalance({ ...baseBalance, amountBaseUnits: 42n }).amountBaseUnits).toBe('42');
  });

  it('rejects unsupported status', () => {
    expect(() => normalizeAssetBalance({ ...baseBalance, status: 'nope' })).toThrow(/Unsupported balance status/);
  });

  it('allows a null fiatValue for unquoted assets', () => {
    expect(normalizeAssetBalance({ ...baseBalance, fiatValue: null }).fiatValue).toBeNull();
  });
});

describe('normalizeWalletPortfolio', () => {
  const portfolio = {
    connections: [baseConnection],
    accounts: [baseAccount],
    networks: [baseNetwork],
    balances: [baseBalance],
  };

  it('normalizes a consistent portfolio', () => {
    const normalized = normalizeWalletPortfolio(portfolio);
    expect(normalized.connections).toHaveLength(1);
    expect(normalized.balances).toHaveLength(1);
  });

  it('rejects a balance referencing an unknown account', () => {
    const broken = { ...portfolio, balances: [{ ...baseBalance, accountId: 'missing' }] };
    expect(() => normalizeWalletPortfolio(broken)).toThrow(/unknown account/);
  });

  it('rejects duplicate ids', () => {
    const broken = { ...portfolio, connections: [baseConnection, baseConnection] };
    expect(() => normalizeWalletPortfolio(broken)).toThrow(/Duplicate connection id/);
  });

  it('keeps identical symbols on different networks distinct', () => {
    const network2 = { ...baseNetwork, id: 'n2', chainId: '0x2105', name: 'Base' };
    const account2 = { ...baseAccount, id: 'a2', networks: ['n2'] };
    const balance2 = { ...baseBalance, id: 'b2', accountId: 'a2', networkId: 'n2' };
    const normalized = normalizeWalletPortfolio({
      connections: [baseConnection],
      accounts: [baseAccount, account2],
      networks: [baseNetwork, network2],
      balances: [baseBalance, balance2],
    });
    const symbols = normalized.balances.map((b) => `${b.networkId}:${b.symbol}`);
    expect(new Set(symbols).size).toBe(2);
  });
});

describe('mergePortfolios', () => {
  it('concatenates balances/connections and dedupes networks by id', () => {
    const p1 = normalizeWalletPortfolio({
      connections: [baseConnection], accounts: [baseAccount], networks: [baseNetwork], balances: [baseBalance],
    });
    const p2 = normalizeWalletPortfolio({
      connections: [{ ...baseConnection, id: 'c2' }],
      accounts: [{ ...baseAccount, id: 'a2', connectionId: 'c2' }],
      networks: [baseNetwork],
      balances: [{ ...baseBalance, id: 'b2', connectionId: 'c2', accountId: 'a2' }],
    });
    const merged = mergePortfolios(p1, p2);
    expect(merged.connections).toHaveLength(2);
    expect(merged.balances).toHaveLength(2);
    expect(merged.networks).toHaveLength(1);
  });
});
