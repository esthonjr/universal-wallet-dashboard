const CONNECTION_KINDS = new Set(['injected', 'remote', 'watch', 'demo']);
const BALANCE_STATUSES = new Set(['current', 'stale', 'unavailable', 'error', 'demo']);
const NETWORK_FAMILIES = new Set(['evm', 'solana', 'bitcoin', 'litecoin', 'bsv']);

const requireText = (value, field) => {
  if (typeof value !== 'string' || !value.trim()) {
    throw new TypeError(`${field} is required`);
  }
  return value.trim();
};

const requireInteger = (value, field) => {
  const normalized = Number(value);
  if (!Number.isInteger(normalized) || normalized < 0) {
    throw new TypeError(`${field} must be a non-negative integer`);
  }
  return normalized;
};

export const normalizeWalletConnection = (connection) => {
  const kind = requireText(connection.kind, 'connection.kind');
  if (!CONNECTION_KINDS.has(kind)) {
    throw new TypeError(`Unsupported connection kind: ${kind}`);
  }

  return {
    id: requireText(connection.id, 'connection.id'),
    adapterId: requireText(connection.adapterId, 'connection.adapterId'),
    walletId: requireText(connection.walletId, 'connection.walletId'),
    walletName: requireText(connection.walletName, 'connection.walletName'),
    kind,
    status: requireText(connection.status, 'connection.status'),
    accounts: [...(connection.accounts || [])],
    connectedAt: requireText(connection.connectedAt, 'connection.connectedAt'),
  };
};

export const normalizeWalletAccount = (account) => ({
  id: requireText(account.id, 'account.id'),
  connectionId: requireText(account.connectionId, 'account.connectionId'),
  address: requireText(account.address, 'account.address'),
  addressFormat: requireText(account.addressFormat, 'account.addressFormat'),
  label: typeof account.label === 'string' ? account.label.trim() : '',
  networks: [...(account.networks || [])],
});

export const normalizeNetwork = (network) => {
  const family = requireText(network.family, 'network.family');
  if (!NETWORK_FAMILIES.has(family)) {
    throw new TypeError(`Unsupported network family: ${family}`);
  }

  return {
    id: requireText(network.id, 'network.id'),
    family,
    ...(network.chainId == null ? {} : { chainId: String(network.chainId) }),
    name: requireText(network.name, 'network.name'),
    nativeAssetId: requireText(network.nativeAssetId, 'network.nativeAssetId'),
  };
};

export const normalizeAssetBalance = (balance) => {
  const status = requireText(balance.status, 'balance.status');
  if (!BALANCE_STATUSES.has(status)) {
    throw new TypeError(`Unsupported balance status: ${status}`);
  }

  if (typeof balance.amountBaseUnits !== 'bigint' && !/^\d+$/.test(String(balance.amountBaseUnits))) {
    throw new TypeError('balance.amountBaseUnits must be a base-unit integer string or bigint');
  }

  const fiatValue = balance.fiatValue == null ? null : Number(balance.fiatValue);
  if (fiatValue != null && (!Number.isFinite(fiatValue) || fiatValue < 0)) {
    throw new TypeError('balance.fiatValue must be a non-negative finite number');
  }

  return {
    id: requireText(balance.id, 'balance.id'),
    connectionId: requireText(balance.connectionId, 'balance.connectionId'),
    accountId: requireText(balance.accountId, 'balance.accountId'),
    networkId: requireText(balance.networkId, 'balance.networkId'),
    assetId: requireText(balance.assetId, 'balance.assetId'),
    symbol: requireText(balance.symbol, 'balance.symbol'),
    name: requireText(balance.name, 'balance.name'),
    amountBaseUnits: String(balance.amountBaseUnits),
    decimals: requireInteger(balance.decimals, 'balance.decimals'),
    fiatValue,
    balanceSource: requireText(balance.balanceSource, 'balance.balanceSource'),
    ...(balance.priceSource ? { priceSource: requireText(balance.priceSource, 'balance.priceSource') } : {}),
    updatedAt: requireText(balance.updatedAt, 'balance.updatedAt'),
    status,
  };
};

const indexUnique = (records, kind) => {
  const index = new Map();
  records.forEach((record) => {
    if (index.has(record.id)) {
      throw new TypeError(`Duplicate ${kind} id: ${record.id}`);
    }
    index.set(record.id, record);
  });
  return index;
};

export const normalizeWalletPortfolio = (portfolio) => {
  const connections = (portfolio.connections || []).map(normalizeWalletConnection);
  const accounts = (portfolio.accounts || []).map(normalizeWalletAccount);
  const networks = (portfolio.networks || []).map(normalizeNetwork);
  const balances = (portfolio.balances || []).map(normalizeAssetBalance);

  const connectionIndex = indexUnique(connections, 'connection');
  const accountIndex = indexUnique(accounts, 'account');
  const networkIndex = indexUnique(networks, 'network');
  indexUnique(balances, 'balance');

  accounts.forEach((account) => {
    if (!connectionIndex.has(account.connectionId)) {
      throw new TypeError(`Account ${account.id} references an unknown connection`);
    }
    account.networks.forEach((networkId) => {
      if (!networkIndex.has(networkId)) {
        throw new TypeError(`Account ${account.id} references an unknown network`);
      }
    });
  });

  balances.forEach((balance) => {
    const account = accountIndex.get(balance.accountId);
    if (!account) {
      throw new TypeError(`Balance ${balance.id} references an unknown account`);
    }
    if (!connectionIndex.has(balance.connectionId) || account.connectionId !== balance.connectionId) {
      throw new TypeError(`Balance ${balance.id} references an unknown or mismatched connection`);
    }
    if (!networkIndex.has(balance.networkId)) {
      throw new TypeError(`Balance ${balance.id} references an unknown network`);
    }
  });

  return { connections, accounts, networks, balances };
};

export const mergePortfolios = (...portfolios) => ({
  connections: portfolios.flatMap((p) => p.connections || []),
  accounts: portfolios.flatMap((p) => p.accounts || []),
  networks: dedupeById(portfolios.flatMap((p) => p.networks || [])),
  balances: portfolios.flatMap((p) => p.balances || []),
});

const dedupeById = (records) => {
  const seen = new Map();
  records.forEach((record) => {
    if (!seen.has(record.id)) {
      seen.set(record.id, record);
    }
  });
  return [...seen.values()];
};
