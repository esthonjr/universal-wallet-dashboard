import { useMemo, useState, useEffect, useCallback, useRef } from 'react';
import { normalizeWalletPortfolio } from './domain/walletModel.js';
import {
  groupBalancesByConnection, groupBalancesByNetwork, groupBalancesByAsset,
  selectKnownPortfolioValue, selectUnpricedAssets, summarizeGroups,
  selectPortfolioDataState,
} from './domain/portfolioSelectors.js';
import demoPortfolioRaw, { loadingConnection } from './fixtures/demoPortfolio.js';
import {
  startEip6963Discovery, detectLegacyProvider, connectProvider,
  readChainId, readNativeBalance, subscribeToProviderEvents,
} from './adapters/eip6963.js';
import { fetchBitcoinWatchBalance, bitcoinWatchProviderName } from './adapters/watchOnlyBitcoin.js';
import { supportedWatchFamilies, validateAddress } from './adapters/addressValidation.js';
import {
  getPreferences, setPreferences, getWatchedAddresses, addWatchedAddress,
  removeWatchedAddress, clearAllDashboardData,
} from './storage/dashboardStorage.js';
import { formatAddress, formatAmount, formatCurrency, formatTimestamp, convertKnownValue, formatNativeHexBalance } from './utils/format.js';

const demoPortfolio = normalizeWalletPortfolio(demoPortfolioRaw);

// ---- Accessible SVG chart with a table fallback (both always rendered) ----
const colors = ['#7dd3fc', '#a78bfa', '#34d399', '#fbbf24', '#fb7185', '#60a5fa', '#f472b6'];

function DonutChart({ summaries, currency, hideBalances }) {
  const total = summaries.reduce((sum, s) => sum + s.knownValue, 0) || 1;
  let cumulative = 0;
  const radius = 42;
  const circumference = 2 * Math.PI * radius;

  return (
    <div className="chart-block">
      <svg viewBox="0 0 100 100" width="160" height="160" role="img" aria-label="Distribution donut chart">
        <circle cx="50" cy="50" r={radius} fill="none" stroke="#1f2937" strokeWidth="14" />
        {summaries.map((s, i) => {
          const fraction = s.knownValue / total;
          const dash = fraction * circumference;
          const el = (
            <circle
              key={s.key}
              cx="50" cy="50" r={radius} fill="none"
              stroke={colors[i % colors.length]} strokeWidth="14"
              strokeDasharray={`${dash} ${circumference - dash}`}
              strokeDashoffset={-cumulative}
              transform="rotate(-90 50 50)"
            />
          );
          cumulative += dash;
          return el;
        })}
      </svg>
      <table className="chart-table">
        <caption className="sr-only">Distribution by amount, as an accessible table</caption>
        <thead><tr><th>Group</th><th>Known value</th><th>Unquoted assets</th></tr></thead>
        <tbody>
          {summaries.map((s, i) => (
            <tr key={s.key}>
              <td><span className="swatch" style={{ background: colors[i % colors.length] }} />{s.label}</td>
              <td>{formatCurrency(convertKnownValue(s.knownValue, currency), currency, { hide: hideBalances })}</td>
              <td>{s.unquotedCount ?? 0}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function BarChart({ summaries, currency, hideBalances }) {
  const max = Math.max(1, ...summaries.map((s) => s.knownValue));
  return (
    <div className="chart-block">
      <svg viewBox={`0 0 200 ${summaries.length * 18 + 4}`} width="100%" height={summaries.length * 18 + 4} role="img" aria-label="Distribution bar chart">
        {summaries.map((s, i) => (
          <rect key={s.key} x="0" y={i * 18 + 2} width={(s.knownValue / max) * 190} height="12" fill={colors[i % colors.length]} rx="2" />
        ))}
      </svg>
      <table className="chart-table">
        <caption className="sr-only">Distribution as an accessible table</caption>
        <thead><tr><th>Group</th><th>Known value</th></tr></thead>
        <tbody>
          {summaries.map((s) => (
            <tr key={s.key}><td>{s.label}</td><td>{formatCurrency(convertKnownValue(s.knownValue, currency), currency, { hide: hideBalances })}</td></tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

// ---- Provider connect (shared by Landing and ConnectPanel) ----

// Hide the legacy window.ethereum fallback when the same provider object has
// already announced itself via EIP-6963. Otherwise the wallet shows up twice.
function mergeProviders(evmProviders, legacyProvider) {
  return [
    ...evmProviders,
    ...(legacyProvider && !evmProviders.some((p) => p.provider === legacyProvider.provider)
      ? [legacyProvider]
      : []),
  ];
}

function useProviderConnect(onConnected) {
  const [busy, setBusy] = useState(null);
  const [error, setError] = useState(null);

  const handleConnect = useCallback(async (detail) => {
    setBusy(detail.info.uuid);
    setError(null);
    try {
      const accounts = await connectProvider(detail);
      if (!accounts.length) throw new Error('No accounts returned.');
      const chainId = await readChainId(detail);
      const balanceHex = await readNativeBalance(detail, accounts[0]).catch(() => null);
      onConnected({ detail, accounts, chainId, balanceHex });
    } catch (e) {
      setError(e?.message || 'Connection was refused or failed.');
    } finally {
      setBusy(null);
    }
  }, [onConnected]);

  return { busy, error, handleConnect };
}

function DetectedProviderCard({ p, busy, onConnect }) {
  return (
    <li className="provider-card detected">
      {p.info.icon ? <img src={p.info.icon} alt="" width="32" height="32" /> : <span className="mark">{p.info.name[0]}</span>}
      <div className="info">
        <strong>{p.info.name}</strong>
        <span className="tag">{p.legacy ? 'legacy fallback' : 'detected'}</span>
      </div>
      <button
        className="btn primary tiny connect"
        disabled={busy === p.info.uuid}
        aria-busy={busy === p.info.uuid}
        aria-label={`Connect ${p.info.name}`}
        onClick={() => onConnect(p)}
      >
        {busy === p.info.uuid ? 'Requesting…' : 'Connect'}
      </button>
    </li>
  );
}

// ---- Landing ----
function Landing({ onExploreDemo, onGoConnect, onGoWatch, evmProviders, legacyProvider, onConnected }) {
  const { busy, error, handleConnect } = useProviderConnect(onConnected);
  const detected = mergeProviders(evmProviders, legacyProvider);
  return (
    <div className="landing">
      <header className="landing-hero">
        <p className="eyebrow">Read-only · Local-first</p>
        <h1>Universal Wallet Dashboard</h1>
        <p className="lede">
          See a portfolio across Ethereum, Base, Polygon, Solana, Bitcoin, Litecoin and BSV in one
          place: as demo data, through a real EVM wallet you connect yourself, or by watching a
          public address. No custody, no signing, no transactions.
        </p>
        <div className="landing-actions">
          <button className="btn primary" onClick={onExploreDemo}>Explore demo</button>
          <button className="btn" onClick={onGoConnect}>Connect wallet</button>
          <button className="btn" onClick={onGoWatch}>Watch public address</button>
        </div>
      </header>

      <section className="provider-section" aria-label="Wallet providers">
        <h2>Providers</h2>
        <ul className="provider-list">
          {detected.map((p) => (
            <DetectedProviderCard key={p.info.uuid} p={p} busy={busy} onConnect={handleConnect} />
          ))}
          {detected.length === 0 && (
            <li className="provider-card unavailable">
              <span className="mark">?</span>
              <div className="info"><strong>No EVM extension detected</strong><span className="tag">unavailable</span></div>
            </li>
          )}
          {['Bitcoin (watch-only)'].map((name) => (
            <li key={name} className="provider-card watch-ready actionable">
              <span className="mark">₿</span>
              <div className="info"><strong>{name}</strong><span className="tag">watch-only ready</span></div>
              <button
                className="btn primary tiny connect"
                aria-label="Watch a Bitcoin public address"
                onClick={onGoWatch}
              >
                Watch address
              </button>
            </li>
          ))}
          {['Litecoin', 'BSV', 'Solana (watch-only)', 'WalletConnect', 'Phantom'].map((name) => (
            <li key={name} className="provider-card planned">
              <span className="mark">…</span>
              <div className="info"><strong>{name}</strong><span className="tag">planned</span></div>
            </li>
          ))}
        </ul>
        {error && <p role="alert" className="error-text">{error}</p>}
      </section>
    </div>
  );
}

// ---- Sidebar ----
function Sidebar({ connections, watched, onDisconnect, onRemoveWatch, onDisconnectAll, activeView, setActiveView }) {
  const hasDisconnectable = watched.length > 0 || connections.some((c) => c.kind !== 'demo');
  return (
    <nav className="sidebar" aria-label="Connections">
      <h2>Connections</h2>
      <button className="link" onClick={() => setActiveView({ kind: 'overview' })} aria-current={activeView.kind === 'overview'}>Consolidated view</button>
      <ul className="connection-list">
        {connections.map((c) => (
          <li key={c.id} className={`connection-item status-${c.status}`}>
            <button className="link" onClick={() => setActiveView({ kind: 'wallet', id: c.id })} aria-current={activeView.kind === 'wallet' && activeView.id === c.id}>
              <strong>{c.walletName}</strong>
              <span className="status-pill">{c.status}</span>
              <span className="meta">{c.accounts.length} account(s)</span>
            </button>
            {c.kind !== 'demo' && (
              <button className="btn tiny" onClick={() => onDisconnect(c.id)}>
                Disconnect<span className="sr-only">{` ${c.walletName}`}</span>
              </button>
            )}
          </li>
        ))}
        {watched.map((w) => (
          <li key={w.id} className="connection-item status-watching">
            <button className="link" onClick={() => setActiveView({ kind: 'wallet', id: w.id })} aria-current={activeView.kind === 'wallet' && activeView.id === w.id}>
              <strong>{w.label || formatAddress(w.address)}</strong>
              <span className="status-pill">watching</span>
              <span className="meta">{w.family}</span>
            </button>
            <button className="btn tiny" onClick={() => onRemoveWatch(w.id)}>
              Remove<span className="sr-only">{` ${w.label || formatAddress(w.address)}`}</span>
            </button>
          </li>
        ))}
      </ul>
      <button className="link" onClick={() => setActiveView({ kind: 'privacy' })} aria-current={activeView.kind === 'privacy'}>Privacy &amp; data sources</button>
      <button className="link" onClick={() => setActiveView({ kind: 'accounts' })} aria-current={activeView.kind === 'accounts'}>Accounts &amp; networks</button>
      <div className="sidebar-actions">
        <button className="btn danger" onClick={onDisconnectAll} disabled={!hasDisconnectable}>Disconnect all</button>
      </div>
    </nav>
  );
}

// ---- Overview / detail views ----
function StatusLine({ portfolio }) {
  const latest = portfolio.balances.reduce((max, b) => (b.updatedAt > max ? b.updatedAt : max), '');
  const state = selectPortfolioDataState(portfolio);
  return (
    <p className="status-line">
      Data status: <span className={`status-pill status-${state}`}>{state}</span>
      {' · '}Last updated {latest ? formatTimestamp(latest) : 'Not available'}
    </p>
  );
}

function Overview({ portfolio, currency, hideBalances, refreshedAt }) {
  const known = selectKnownPortfolioValue(portfolio);
  const unpriced = selectUnpricedAssets(portfolio);
  const byConnection = summarizeGroups(groupBalancesByConnection(portfolio), (id) => (
    portfolio.connections.find((c) => c.id === id)?.walletName || id
  ));
  const byNetwork = summarizeGroups(groupBalancesByNetwork(portfolio), (id) => (
    portfolio.networks.find((n) => n.id === id)?.name || id
  ));
  const byAsset = summarizeGroups(groupBalancesByAsset(portfolio), (key) => {
    const [networkId, assetId] = key.split(':');
    const balance = portfolio.balances.find((b) => b.networkId === networkId && b.assetId === assetId);
    const network = portfolio.networks.find((n) => n.id === networkId);
    return `${balance?.symbol || assetId} · ${network?.name || networkId}`;
  });

  return (
    <section aria-label="Consolidated overview">
      <h2>Consolidated overview</h2>
      <StatusLine portfolio={portfolio} />
      {refreshedAt && <p className="status-line">Refreshed at {formatTimestamp(refreshedAt)}</p>}
      <p className="known-total">Known total: <strong>{formatCurrency(convertKnownValue(known, currency), currency, { hide: hideBalances })}</strong></p>
      <p className="unquoted-note">{unpriced.length} unquoted asset(s) excluded from the known total (no price source available).</p>

      <div className="grid-2">
        <div><h3>By wallet</h3><DonutChart summaries={byConnection} currency={currency} hideBalances={hideBalances} /></div>
        <div><h3>By network</h3><BarChart summaries={byNetwork} currency={currency} hideBalances={hideBalances} /></div>
      </div>
      <h3>By asset</h3>
      <BarChart summaries={byAsset} currency={currency} hideBalances={hideBalances} />

      {unpriced.length > 0 && (
        <div className="unquoted-section">
          <h3>Unquoted assets</h3>
          <table className="chart-table">
            <thead><tr><th>Symbol</th><th>Network</th><th>Amount</th><th>Status</th></tr></thead>
            <tbody>
              {unpriced.map((b) => (
                <tr key={b.id}>
                  <td>{b.symbol}</td>
                  <td>{portfolio.networks.find((n) => n.id === b.networkId)?.name || b.networkId}</td>
                  <td>{hideBalances ? '••••' : formatAmount(b.amountBaseUnits, b.decimals)}</td>
                  <td>{b.status}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}

function WalletDetail({ portfolio, connectionId, currency, hideBalances }) {
  const connection = portfolio.connections.find((c) => c.id === connectionId);
  const balances = portfolio.balances.filter((b) => b.connectionId === connectionId);
  if (!connection) return <p>Unknown connection.</p>;
  return (
    <section aria-label={`Wallet detail for ${connection.walletName}`}>
      <h2>{connection.walletName}</h2>
      <p className="status-line">Status: {connection.status} · Connected {formatTimestamp(connection.connectedAt)}</p>
      <table className="chart-table">
        <thead><tr><th>Asset</th><th>Network</th><th>Amount</th><th>Value</th><th>Status</th><th>Updated</th></tr></thead>
        <tbody>
          {balances.map((b) => (
            <tr key={b.id}>
              <td>{b.symbol}</td>
              <td>{portfolio.networks.find((n) => n.id === b.networkId)?.name || b.networkId}</td>
              <td>{hideBalances ? '••••' : formatAmount(b.amountBaseUnits, b.decimals)}</td>
              <td>{b.fiatValue == null ? 'Unquoted' : formatCurrency(convertKnownValue(b.fiatValue, currency), currency, { hide: hideBalances })}</td>
              <td>{b.status}</td>
              <td>{formatTimestamp(b.updatedAt)}</td>
            </tr>
          ))}
          {balances.length === 0 && <tr><td colSpan="6">No balances yet.</td></tr>}
        </tbody>
      </table>
    </section>
  );
}

function AccountsAndNetworks({ portfolio }) {
  return (
    <section aria-label="Accounts and networks">
      <h2>Accounts</h2>
      <table className="chart-table">
        <thead><tr><th>Account</th><th>Address</th><th>Networks</th></tr></thead>
        <tbody>
          {portfolio.accounts.map((a) => (
            <tr key={a.id}><td>{a.label || a.id}</td><td>{formatAddress(a.address)}</td><td>{a.networks.join(', ')}</td></tr>
          ))}
        </tbody>
      </table>
      <h2>Networks</h2>
      <table className="chart-table">
        <thead><tr><th>Network</th><th>Family</th><th>Chain ID</th></tr></thead>
        <tbody>
          {portfolio.networks.map((n) => (
            <tr key={n.id}><td>{n.name}</td><td>{n.family}</td><td>{n.chainId || 'Not available'}</td></tr>
          ))}
        </tbody>
      </table>
    </section>
  );
}

function PrivacyPanel() {
  return (
    <section aria-label="Privacy and data sources">
      <h2>Privacy &amp; data sources</h2>
      <p>This app has no backend of its own. Everything you see is computed in your browser.</p>
      <ul>
        <li><strong>Demo data</strong> never leaves your device. It is a static fixture.</li>
        <li><strong>Real EVM connections</strong> talk directly to your installed wallet extension over EIP-1193/EIP-6963. No account is requested until you click Connect.</li>
        <li><strong>Watch-only Bitcoin</strong> sends only the public address you enter to <code>{bitcoinWatchProviderName}</code> (mempool.space), a public, key-less API, whenever you request a refresh.</li>
        <li>Preferences and watched addresses are stored locally under the <code>uwd:</code> namespace. Clearing local data removes only these keys.</li>
        <li>No provider object, private key, seed phrase or signature is ever stored or requested.</li>
      </ul>
    </section>
  );
}

// ---- Connect / Watch flows ----
function ConnectPanel({ evmProviders, legacyProvider, onConnected }) {
  const { busy, error, handleConnect } = useProviderConnect(onConnected);
  const all = mergeProviders(evmProviders, legacyProvider);

  return (
    <section aria-label="Connect an EVM wallet">
      <h2>Connect wallet</h2>
      <p>Accounts are requested only after you click Connect below (EIP-6963, with legacy <code>window.ethereum</code> fallback).</p>
      {all.length === 0 && <p>No EVM wallet extension was detected in this browser.</p>}
      <ul className="provider-list">
        {all.map((p) => (
          <DetectedProviderCard key={p.info.uuid} p={p} busy={busy} onConnect={handleConnect} />
        ))}
      </ul>
      <p className="status-line">
        Disconnecting here removes the connection and its listeners from this app only. It does not
        revoke the permission you granted inside the wallet extension. Revoke that permission from the extension.
      </p>
      {error && <p role="alert" className="error-text">{error}</p>}
    </section>
  );
}

function WatchPanel({ onAdd }) {
  const [family, setFamily] = useState('bitcoin');
  const [address, setAddress] = useState('');
  const [label, setLabel] = useState('');
  const [error, setError] = useState(null);

  const submit = (e) => {
    e.preventDefault();
    const validation = validateAddress(family, address);
    if (!validation.valid) {
      setError(validation.reason);
      return;
    }
    setError(null);
    onAdd({ id: `watch-${Date.now()}`, family, address: validation.address, label });
    setAddress('');
    setLabel('');
  };

  return (
    <section aria-label="Watch a public address">
      <h2>Watch public address</h2>
      <p>Only Bitcoin performs a real balance lookup right now (via mempool.space). Other families are accepted and validated but shown as planned.</p>
      <form onSubmit={submit} className="watch-form">
        <label>
          Network family
          <select value={family} onChange={(e) => setFamily(e.target.value)}>
            {supportedWatchFamilies.map((f) => <option key={f} value={f}>{f}</option>)}
          </select>
        </label>
        <label>
          Public address
          <input value={address} onChange={(e) => setAddress(e.target.value)} placeholder="bc1..." />
        </label>
        <label>
          Label (optional)
          <input value={label} onChange={(e) => setLabel(e.target.value)} />
        </label>
        <button className="btn primary" type="submit">Add watched address</button>
      </form>
      {error && <p role="alert" className="error-text">{error}</p>}
    </section>
  );
}

// ---- App shell ----
export default function App() {
  const [prefs, setPrefsState] = useState(() => getPreferences());
  const [watched, setWatched] = useState(() => getWatchedAddresses());
  const [screen, setScreen] = useState('landing'); // landing | dashboard
  const [activeView, setActiveView] = useState({ kind: 'overview' });
  const [evmProviders, setEvmProviders] = useState([]);
  const [legacyProvider, setLegacyProvider] = useState(null);
  const [realConnections, setRealConnections] = useState([]); // {connection, listenersCleanup}
  const [watchResults, setWatchResults] = useState({});
  const [refreshedAt, setRefreshedAt] = useState(null);
  const connectionsRef = useRef([]);

  useEffect(() => { connectionsRef.current = realConnections; }, [realConnections]);

  useEffect(() => {
    const cleanup = startEip6963Discovery((detail) => setEvmProviders((prev) => (
      prev.some((p) => p.info.uuid === detail.info.uuid) ? prev : [...prev, detail]
    )));
    setLegacyProvider(detectLegacyProvider());
    return cleanup;
  }, []);

  // Listener teardown must happen only when the app unmounts, never on every
  // connection-list change, which would silently kill the listeners of
  // connections that are still active.
  useEffect(() => () => {
    connectionsRef.current.forEach((r) => r.cleanupListeners?.());
  }, []);

  const refreshWatched = useCallback((entries) => {
    entries.forEach((entry) => {
      if (entry.family !== 'bitcoin') {
        setWatchResults((prev) => ({
          ...prev,
          [entry.id]: {
            ok: false,
            kind: 'planned',
            message: `Watch-only balances for ${entry.family} are planned; no balance is fetched or invented for this address yet.`,
          },
        }));
        return;
      }
      setWatchResults((prev) => ({ ...prev, [entry.id]: { ok: false, kind: 'loading', message: 'Loading…' } }));
      fetchBitcoinWatchBalance(entry.address).then((result) => {
        setWatchResults((prev) => ({ ...prev, [entry.id]: result }));
      });
    });
  }, []);

  // Watched addresses restored from localStorage must be resolved too,
  // otherwise they would sit in a permanent "loading" state.
  useEffect(() => {
    refreshWatched(watched);
    setRefreshedAt(new Date().toISOString());
  }, [refreshWatched, watched]);

  const updatePrefs = useCallback((patch) => {
    setPrefsState((prev) => ({ ...prev, ...patch }));
    setPreferences(patch);
  }, []);

  const handleConnected = useCallback(({ detail, accounts, chainId, balanceHex }) => {
    const id = `evm-${detail.info.uuid}`;
    const cleanupListeners = subscribeToProviderEvents(detail, {
      onAccountsChanged: (next) => setRealConnections((prev) => prev.map((r) => (
        r.id === id ? { ...r, accounts: next, status: next.length ? 'connected' : 'disconnected' } : r
      ))),
      onChainChanged: (nextChainId) => setRealConnections((prev) => prev.map((r) => (
        r.id === id ? { ...r, chainId: nextChainId } : r
      ))),
    });
    setRealConnections((prev) => [
      ...prev.filter((r) => r.id !== id),
      { id, name: detail.info.name, accounts, chainId, balanceHex, cleanupListeners, status: 'connected' },
    ]);
    // A real wallet is now connected: demo mode turns off automatically and the
    // choice persists. This runs only on success. Errors and cancellations never get here.
    updatePrefs({ demoMode: false });
    setScreen('dashboard');
    setActiveView({ kind: 'wallet', id });
  }, [updatePrefs]);

  const disconnectReal = (id) => {
    // Side effects must not run inside a state updater (React may call it twice).
    const target = realConnections.find((r) => r.id === id);
    target?.cleanupListeners?.();
    setRealConnections((prev) => prev.filter((r) => r.id !== id));
    setActiveView((v) => (v.kind === 'wallet' && v.id === id ? { kind: 'overview' } : v));
  };

  const addWatch = (entry) => {
    const next = addWatchedAddress(entry);
    setWatched(next);
    refreshWatched([entry]);
    setScreen('dashboard');
    setActiveView({ kind: 'wallet', id: entry.id });
  };

  const removeWatch = (id) => {
    setWatched(removeWatchedAddress(id));
    setWatchResults((prev) => { const next = { ...prev }; delete next[id]; return next; });
    setActiveView((v) => (v.kind === 'wallet' && v.id === id ? { kind: 'overview' } : v));
  };

  const disconnectAll = () => {
    realConnections.forEach((r) => r.cleanupListeners?.());
    setRealConnections([]);
    watched.forEach((w) => removeWatchedAddress(w.id));
    setWatched([]);
    setWatchResults({});
    setActiveView({ kind: 'overview' });
  };

  const refreshAll = () => {
    refreshWatched(watched);
    setRefreshedAt(new Date().toISOString());
  };

  const resetDemo = () => {
    updatePrefs({ demoMode: true });
    setActiveView({ kind: 'overview' });
    setRefreshedAt(new Date().toISOString());
  };

  const clearLocalData = () => {
    clearAllDashboardData();
    setPrefsState(getPreferences());
    setWatched([]);
    setWatchResults({});
    setActiveView({ kind: 'overview' });
  };

  const demoConnections = useMemo(() => (
    prefs.demoMode ? demoPortfolio.connections : []
  ), [prefs.demoMode]);
  const demoBalances = useMemo(() => (
    prefs.demoMode ? demoPortfolio.balances : []
  ), [prefs.demoMode]);
  const combinedPortfolio = useMemo(() => normalizeWalletPortfolio({
    connections: demoConnections,
    accounts: prefs.demoMode ? demoPortfolio.accounts : [],
    networks: demoPortfolio.networks,
    balances: demoBalances,
  }), [demoConnections, demoBalances, prefs.demoMode]);

  if (screen === 'landing') {
    return (
      <Landing
        evmProviders={evmProviders}
        legacyProvider={legacyProvider}
        onConnected={handleConnected}
        onExploreDemo={() => { setScreen('dashboard'); setActiveView({ kind: 'overview' }); }}
        onGoConnect={() => { setScreen('dashboard'); setActiveView({ kind: 'connect' }); }}
        onGoWatch={() => { setScreen('dashboard'); setActiveView({ kind: 'watch' }); }}
      />
    );
  }

  const allConnections = [
    ...(prefs.demoMode ? demoConnections : []),
    ...(prefs.demoMode ? [loadingConnection] : []),
    ...realConnections.map((r) => ({ id: r.id, walletName: r.name, status: r.status, accounts: r.accounts, kind: 'injected' })),
  ];

  return (
    <div className="app-shell">
      <header className="topbar">
        <button className="link" onClick={() => setScreen('landing')}>&larr; Universal Wallet Dashboard</button>
        <div className="toolbar">
          <button className="btn tiny" onClick={refreshAll}>Refresh</button>
          <button className="btn tiny" onClick={() => updatePrefs({ hideBalances: !prefs.hideBalances })}>
            {prefs.hideBalances ? 'Show balances' : 'Hide balances'}
          </button>
          <button className="btn tiny" onClick={() => updatePrefs({ currency: prefs.currency === 'USD' ? 'BRL' : 'USD' })}>
            Currency: {prefs.currency}
          </button>
          <button className="btn tiny" onClick={() => updatePrefs({ demoMode: !prefs.demoMode })}>
            Demo: {prefs.demoMode ? 'on' : 'off'}
          </button>
          <button className="btn tiny" onClick={resetDemo}>Reset demo</button>
          <button className="btn tiny danger" onClick={clearLocalData}>Clear local data</button>
        </div>
      </header>
      <div className="app-body">
        <Sidebar
          connections={allConnections}
          watched={watched}
          onDisconnect={disconnectReal}
          onRemoveWatch={removeWatch}
          onDisconnectAll={disconnectAll}
          activeView={activeView}
          setActiveView={setActiveView}
        />
        <main className="main-panel">
          {activeView.kind === 'overview' && <Overview portfolio={combinedPortfolio} currency={prefs.currency} hideBalances={prefs.hideBalances} refreshedAt={refreshedAt} />}
          {activeView.kind === 'connect' && <ConnectPanel evmProviders={evmProviders} legacyProvider={legacyProvider} onConnected={handleConnected} />}
          {activeView.kind === 'watch' && <WatchPanel onAdd={addWatch} />}
          {activeView.kind === 'accounts' && <AccountsAndNetworks portfolio={combinedPortfolio} />}
          {activeView.kind === 'privacy' && <PrivacyPanel />}
          {activeView.kind === 'wallet' && activeView.id === loadingConnection.id && (
            <section aria-label={`Wallet detail for ${loadingConnection.walletName}`}>
              <h2>{loadingConnection.walletName}</h2>
              <p className="status-line">Status: <span className="status-pill status-connecting">connecting</span>; demo example of a connection still loading its balances.</p>
            </section>
          )}
          {activeView.kind === 'wallet' && activeView.id.startsWith('demo-') && activeView.id !== loadingConnection.id && (
            <WalletDetail portfolio={combinedPortfolio} connectionId={activeView.id} currency={prefs.currency} hideBalances={prefs.hideBalances} />
          )}
          {activeView.kind === 'wallet' && activeView.id.startsWith('evm-') && (() => {
            const r = realConnections.find((rc) => rc.id === activeView.id);
            if (!r) return <p>Connection no longer available.</p>;
            return (
              <section aria-label={`Wallet detail for ${r.name}`}>
                <h2>{r.name}</h2>
                <p className="status-line">Status: <span className={`status-pill status-${r.status}`}>{r.status}</span> · Chain {r.chainId || 'unknown'}</p>
                <table className="chart-table">
                  <thead><tr><th>Account</th><th>Native balance</th></tr></thead>
                  <tbody>{r.accounts.map((a) => (
                    <tr key={a}>
                      <td>{formatAddress(a)}</td>
                      <td>{prefs.hideBalances ? '••••' : formatNativeHexBalance(r.balanceHex)}</td>
                    </tr>
                  ))}</tbody>
                </table>
                <p className="status-line">
                  Disconnect removes this connection and its listeners from the app only; it does not
                  revoke the permission stored in your wallet extension.
                </p>
              </section>
            );
          })()}
          {activeView.kind === 'wallet' && activeView.id.startsWith('watch-') && (() => {
            const w = watched.find((x) => x.id === activeView.id);
            const result = watchResults[activeView.id];
            if (!w) return <p>Watched address removed.</p>;
            return (
              <section aria-label="Watched address detail">
                <h2>{w.label || formatAddress(w.address)}</h2>
                <p className="status-line">{w.family} · {formatAddress(w.address)}</p>
                {result?.kind === 'loading' && <p>Loading…</p>}
                {!result && <p>Not requested yet.</p>}
                {result && result.ok && (
                  <p>
                    Balance: {prefs.hideBalances ? '••••' : `${formatAmount(result.amountBaseUnits, result.decimals)} ${result.symbol}`}
                    {' '}via {result.provider} at {formatTimestamp(result.requestedAt)}. Sent: {JSON.stringify(result.sentData)}
                  </p>
                )}
                {result && !result.ok && result.kind === 'planned' && (
                  <p className="status-line"><span className="status-pill status-planned">planned</span> {result.message}</p>
                )}
                {result && !result.ok && result.kind !== 'planned' && result.kind !== 'loading' && (
                  <p role="alert" className="error-text">{result.message}</p>
                )}
                <p className="status-line">Only this public address is sent to {bitcoinWatchProviderName} when a refresh is requested.</p>
              </section>
            );
          })()}
        </main>
      </div>
    </div>
  );
}
