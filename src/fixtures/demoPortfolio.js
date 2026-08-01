// Demo portfolio fixture. Every wallet name, address and amount is
// deliberately fictional/round so nothing here could be mistaken for a real
// visitor's funds. Covers Ethereum, Base, Polygon, Solana, Bitcoin, Litecoin
// and BSV; quoted and unquoted assets; and current/stale/unavailable/error
// states (plus a separate "connecting" loading example below).
const t = (offsetMinutes = 0) => new Date(Date.UTC(2026, 6, 31, 12, 0, 0) - offsetMinutes * 60000).toISOString();

const demoPortfolio = {
  connections: [
    { id: 'demo-nova', adapterId: 'demo', walletId: 'nova', walletName: 'Nova Cold Wallet', kind: 'demo', status: 'demo', accounts: ['nova-main'], connectedAt: t(120) },
    { id: 'demo-aurora', adapterId: 'demo', walletId: 'aurora', walletName: 'Aurora Mobile', kind: 'demo', status: 'demo', accounts: ['aurora-main'], connectedAt: t(45) },
    { id: 'demo-borealis', adapterId: 'demo', walletId: 'borealis', walletName: 'Borealis Hardware', kind: 'demo', status: 'demo', accounts: ['borealis-main'], connectedAt: t(600) },
    { id: 'demo-comet', adapterId: 'demo', walletId: 'comet', walletName: 'Comet Watch', kind: 'demo', status: 'demo', accounts: ['comet-main'], connectedAt: t(15) },
  ],
  accounts: [
    { id: 'nova-main', connectionId: 'demo-nova', address: 'demo:nova:0x9a1c', addressFormat: 'evm', label: 'Nova main', networks: ['ethereum', 'base', 'polygon'] },
    { id: 'aurora-main', connectionId: 'demo-aurora', address: 'demo:aurora:sol4f2', addressFormat: 'solana', label: 'Aurora main', networks: ['solana', 'base'] },
    { id: 'borealis-main', connectionId: 'demo-borealis', address: 'demo:borealis:bc1q', addressFormat: 'bitcoin', label: 'Borealis cold storage', networks: ['bitcoin', 'litecoin'] },
    { id: 'comet-main', connectionId: 'demo-comet', address: 'demo:comet:1bsv', addressFormat: 'bsv', label: 'Comet legacy', networks: ['bsv', 'ethereum'] },
  ],
  networks: [
    { id: 'ethereum', family: 'evm', chainId: '0x1', name: 'Ethereum', nativeAssetId: 'native' },
    { id: 'base', family: 'evm', chainId: '0x2105', name: 'Base', nativeAssetId: 'native' },
    { id: 'polygon', family: 'evm', chainId: '0x89', name: 'Polygon', nativeAssetId: 'native' },
    { id: 'solana', family: 'solana', name: 'Solana', nativeAssetId: 'native' },
    { id: 'bitcoin', family: 'bitcoin', name: 'Bitcoin', nativeAssetId: 'native' },
    { id: 'litecoin', family: 'litecoin', name: 'Litecoin', nativeAssetId: 'native' },
    { id: 'bsv', family: 'bsv', name: 'Bitcoin SV', nativeAssetId: 'native' },
  ],
  balances: [
    // Nova (current): ETH on three different networks, deliberately distinct
    { id: 'nova-eth', connectionId: 'demo-nova', accountId: 'nova-main', networkId: 'ethereum', assetId: 'native', symbol: 'ETH', name: 'Ether', amountBaseUnits: '2400000000000000000', decimals: 18, fiatValue: 6000, balanceSource: 'demo-fixture', priceSource: 'demo-fixture', updatedAt: t(5), status: 'current' },
    { id: 'nova-base-eth', connectionId: 'demo-nova', accountId: 'nova-main', networkId: 'base', assetId: 'native', symbol: 'ETH', name: 'Ether', amountBaseUnits: '500000000000000000', decimals: 18, fiatValue: 1250, balanceSource: 'demo-fixture', priceSource: 'demo-fixture', updatedAt: t(5), status: 'current' },
    { id: 'nova-usdc-eth', connectionId: 'demo-nova', accountId: 'nova-main', networkId: 'ethereum', assetId: 'usdc-ethereum', symbol: 'USDC', name: 'USD Coin', amountBaseUnits: '1200000000', decimals: 6, fiatValue: 1200, balanceSource: 'demo-fixture', priceSource: 'demo-fixture', updatedAt: t(5), status: 'current' },
    { id: 'nova-matic', connectionId: 'demo-nova', accountId: 'nova-main', networkId: 'polygon', assetId: 'native', symbol: 'POL', name: 'Polygon', amountBaseUnits: '3000000000000000000000', decimals: 18, fiatValue: 1500, balanceSource: 'demo-fixture', priceSource: 'demo-fixture', updatedAt: t(5), status: 'current' },

    // Aurora (partial: one current, one stale)
    { id: 'aurora-sol', connectionId: 'demo-aurora', accountId: 'aurora-main', networkId: 'solana', assetId: 'native', symbol: 'SOL', name: 'Solana', amountBaseUnits: '18000000000', decimals: 9, fiatValue: 2700, balanceSource: 'demo-fixture', priceSource: 'demo-fixture', updatedAt: t(5), status: 'current' },
    { id: 'aurora-usdc-base', connectionId: 'demo-aurora', accountId: 'aurora-main', networkId: 'base', assetId: 'usdc-base', symbol: 'USDC', name: 'USD Coin', amountBaseUnits: '340000000', decimals: 6, fiatValue: 340, balanceSource: 'demo-fixture', priceSource: 'demo-fixture', updatedAt: t(180), status: 'stale' },

    // Borealis (unavailable example + unquoted asset)
    { id: 'borealis-btc', connectionId: 'demo-borealis', accountId: 'borealis-main', networkId: 'bitcoin', assetId: 'native', symbol: 'BTC', name: 'Bitcoin', amountBaseUnits: '75000000', decimals: 8, fiatValue: 4700, balanceSource: 'demo-fixture', priceSource: 'demo-fixture', updatedAt: t(600), status: 'current' },
    { id: 'borealis-ltc', connectionId: 'demo-borealis', accountId: 'borealis-main', networkId: 'litecoin', assetId: 'native', symbol: 'LTC', name: 'Litecoin', amountBaseUnits: '1200000000', decimals: 8, fiatValue: null, balanceSource: 'demo-fixture', updatedAt: t(600), status: 'unavailable' },

    // Comet (small legacy holdings, unquoted BSV, and a failed lookup example)
    { id: 'comet-bsv', connectionId: 'demo-comet', accountId: 'comet-main', networkId: 'bsv', assetId: 'native', symbol: 'BSV', name: 'Bitcoin SV', amountBaseUnits: '250000000', decimals: 8, fiatValue: null, balanceSource: 'demo-fixture', updatedAt: t(15), status: 'unavailable' },
    { id: 'comet-usdt-eth', connectionId: 'demo-comet', accountId: 'comet-main', networkId: 'ethereum', assetId: 'usdt-ethereum', symbol: 'USDT', name: 'Tether USD', amountBaseUnits: '0', decimals: 6, fiatValue: null, balanceSource: 'demo-fixture', updatedAt: t(15), status: 'error' },
    { id: 'comet-eth-dust', connectionId: 'demo-comet', accountId: 'comet-main', networkId: 'ethereum', assetId: 'native', symbol: 'ETH', name: 'Ether', amountBaseUnits: '30000000000000000', decimals: 18, fiatValue: 75, balanceSource: 'demo-fixture', priceSource: 'demo-fixture', updatedAt: t(15), status: 'current' },
  ],
};

export default demoPortfolio;

// A connection shown mid-refresh in the "loading" example on the sidebar.
// kept separate from the normalized model (loading is a transient UI state,
// not a persisted balance status).
export const loadingConnection = {
  id: 'demo-glacier',
  adapterId: 'demo',
  walletId: 'glacier',
  walletName: 'Glacier Multisig',
  kind: 'demo',
  status: 'connecting',
  accounts: [],
  connectedAt: t(0),
};
