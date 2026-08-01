const groupBalances = (portfolio, keyFor) => {
  const groups = new Map();
  (portfolio.balances || []).forEach((balance) => {
    const key = keyFor(balance);
    const group = groups.get(key) || [];
    group.push(balance);
    groups.set(key, group);
  });
  return groups;
};

export const groupBalancesByConnection = (portfolio) => (
  groupBalances(portfolio, (balance) => balance.connectionId)
);

export const groupBalancesByNetwork = (portfolio) => (
  groupBalances(portfolio, (balance) => balance.networkId)
);

export const groupBalancesByAsset = (portfolio) => (
  groupBalances(portfolio, (balance) => `${balance.networkId}:${balance.assetId}`)
);

export const selectKnownPortfolioValue = (portfolio) => (
  (portfolio.balances || []).reduce((total, balance) => (
    balance.fiatValue == null ? total : total + balance.fiatValue
  ), 0)
);

export const selectUnpricedAssets = (portfolio) => (
  (portfolio.balances || []).filter((balance) => balance.fiatValue == null)
);

export const selectPortfolioDataState = (portfolio) => {
  const balances = portfolio.balances || [];
  if (balances.length === 0) {
    return 'empty';
  }

  const statuses = new Set(balances.map((balance) => balance.status));
  if ([...statuses].every((status) => status === 'stale')) {
    return 'stale';
  }
  if ([...statuses].every((status) => status === 'unavailable' || status === 'error')) {
    return 'error';
  }
  if (statuses.has('unavailable') || statuses.has('stale') || statuses.has('error')) {
    return 'partial';
  }
  if ([...statuses].every((status) => status === 'demo')) {
    return 'demo';
  }
  return 'current';
};

// Turns a Map<key, AssetBalance[]> (as produced by the groupBy* selectors above)
// into a sorted array of summaries suitable for charts and their accessible
// table equivalents. Known value only sums priced balances; unquoted assets
// are counted but excluded from knownValue, matching the "known total is
// separate from unquoted" acceptance rule.
export const summarizeGroups = (groupsMap, labelFor = (key) => key) => (
  [...groupsMap.entries()]
    .map(([key, balances]) => {
      const knownValue = balances.reduce((total, balance) => (
        balance.fiatValue == null ? total : total + balance.fiatValue
      ), 0);
      const unquotedCount = balances.filter((balance) => balance.fiatValue == null).length;
      return { key, label: labelFor(key), balances, knownValue, unquotedCount };
    })
    .sort((a, b) => b.knownValue - a.knownValue)
);
