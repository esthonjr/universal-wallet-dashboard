import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { render, screen, fireEvent, waitFor, act, cleanup } from '@testing-library/react';
import App from './App.jsx';

const makeProvider = (uuid, name) => {
  const listeners = [];
  const provider = {
    request: vi.fn(async ({ method }) => {
      if (method === 'eth_requestAccounts') return ['0x1111111111111111111111111111111111111111'];
      if (method === 'eth_accounts') return [];
      if (method === 'eth_chainId') return '0x1';
      if (method === 'eth_getBalance') return '0x1bc16d674ec80000'; // 2 ETH
      throw new Error(`unexpected method ${method}`);
    }),
    on: vi.fn((event, handler) => listeners.push([event, handler])),
    removeListener: vi.fn(),
  };
  return { info: { uuid, name, icon: null, rdns: `test.${uuid}` }, provider, listeners };
};

const announce = (detail) => act(() => {
  window.dispatchEvent(new CustomEvent('eip6963:announceProvider', { detail }));
});

beforeEach(() => {
  window.localStorage.clear();
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe('landing', () => {
  it('shows the three entry actions and never requests accounts before a click', async () => {
    const p = makeProvider('uuid-a', 'Alpha Wallet');
    render(<App />);
    announce(p);

    expect(screen.getByRole('button', { name: 'Explore demo' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Connect wallet' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Watch public address' })).toBeTruthy();
    expect(await screen.findByText('Alpha Wallet')).toBeTruthy();
    expect(p.provider.request).not.toHaveBeenCalled();
  });

  it('dedupes repeated EIP-6963 announcements of the same provider', async () => {
    const p = makeProvider('uuid-a', 'Alpha Wallet');
    render(<App />);
    announce(p);
    announce(p);
    expect(await screen.findAllByText('Alpha Wallet')).toHaveLength(1);
  });
});

describe('landing provider connect', () => {
  it('connects a detected provider directly from its landing card', async () => {
    const p = makeProvider('uuid-a', 'Alpha Wallet');
    render(<App />);
    announce(p);
    fireEvent.click(await screen.findByRole('button', { name: 'Connect Alpha Wallet' }));
    await waitFor(() => expect(screen.getByRole('heading', { name: 'Alpha Wallet' })).toBeTruthy());
    const methods = p.provider.request.mock.calls.map((c) => c[0].method);
    expect(methods).toContain('eth_requestAccounts');
  });

  it('gives each detected landing card a uniquely named connect action', async () => {
    const a = makeProvider('uuid-a', 'Alpha Wallet');
    const b = makeProvider('uuid-b', 'Beta Wallet');
    render(<App />);
    announce(a);
    announce(b);
    expect(await screen.findByRole('button', { name: 'Connect Alpha Wallet' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Connect Beta Wallet' })).toBeTruthy();
  });

  it('shows the legacy fallback on the landing only when it is a distinct provider', async () => {
    const p = makeProvider('uuid-a', 'Alpha Wallet');
    window.ethereum = p.provider;
    try {
      render(<App />);
      announce(p);
      expect(await screen.findAllByRole('button', { name: /^Connect [^w]/ })).toHaveLength(1);
      expect(screen.queryByText('legacy fallback')).toBeNull();
    } finally {
      delete window.ethereum;
    }
  });

  it('turns demo mode off and persists it only after a successful connection', async () => {
    const p = makeProvider('uuid-a', 'Alpha Wallet');
    render(<App />);
    announce(p);
    fireEvent.click(await screen.findByRole('button', { name: 'Connect Alpha Wallet' }));
    await waitFor(() => expect(screen.getByRole('button', { name: 'Demo: off' })).toBeTruthy());
    expect(window.localStorage.getItem('uwd:v1:preferences')).toContain('"demoMode":false');
    // Demo connections/balances are gone; the real one remains.
    expect(screen.queryByText('Nova Cold Wallet')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Consolidated view' }));
    expect(screen.queryByText('Nova Cold Wallet')).toBeNull();
    expect(screen.getAllByText('Alpha Wallet').length).toBeGreaterThan(0);
  });

  it('keeps demo mode on when the user cancels or the connection fails', async () => {
    const p = makeProvider('uuid-a', 'Alpha Wallet');
    p.provider.request = vi.fn(async () => { throw new Error('User rejected the request.'); });
    render(<App />);
    announce(p);
    fireEvent.click(await screen.findByRole('button', { name: 'Connect Alpha Wallet' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('User rejected the request.');
    // Still on the landing, demo preference untouched.
    expect(window.localStorage.getItem('uwd:v1:preferences') || '').not.toContain('"demoMode":false');
    fireEvent.click(screen.getByRole('button', { name: 'Explore demo' }));
    expect(screen.getByRole('button', { name: 'Demo: on' })).toBeTruthy();
    expect(screen.getAllByText('Nova Cold Wallet').length).toBeGreaterThan(0);
  });

  it('keeps the persisted demo-off preference across a reload', async () => {
    window.localStorage.setItem('uwd:v1:preferences', JSON.stringify({ demoMode: false }));
    render(<App />);
    fireEvent.click(screen.getByRole('button', { name: 'Explore demo' }));
    expect(screen.getByRole('button', { name: 'Demo: off' })).toBeTruthy();
    expect(screen.queryByText('Nova Cold Wallet')).toBeNull();
  });
});

describe('demo dashboard', () => {
  const openDemo = () => {
    render(<App />);
    fireEvent.click(screen.getByRole('button', { name: 'Explore demo' }));
  };

  it('renders a known total, an unquoted section and accessible chart tables', () => {
    openDemo();
    expect(screen.getByText(/Known total:/)).toBeTruthy();
    expect(screen.getByRole('heading', { name: 'Unquoted assets' })).toBeTruthy();
    const tables = screen.getAllByRole('table');
    expect(tables.length).toBeGreaterThanOrEqual(4);
    expect(screen.getAllByText('Distribution by amount, as an accessible table').length).toBeGreaterThan(0);
  });

  it('keeps the same symbol distinct per network in the by-asset breakdown', () => {
    openDemo();
    expect(screen.getByText('ETH · Ethereum')).toBeTruthy();
    expect(screen.getByText('ETH · Base')).toBeTruthy();
  });

  it('exposes an error and a stale example in the demo data status', () => {
    openDemo();
    expect(screen.getByText('partial')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: /Comet Watch/ }));
    expect(screen.getByText('error')).toBeTruthy();
  });

  it('hides balances when the visitor asks for it', () => {
    openDemo();
    fireEvent.click(screen.getByRole('button', { name: 'Hide balances' }));
    expect(screen.getAllByText('••••').length).toBeGreaterThan(0);
    expect(screen.getByRole('button', { name: 'Show balances' })).toBeTruthy();
  });

  it('switches currency and persists the preference locally', () => {
    openDemo();
    fireEvent.click(screen.getByRole('button', { name: 'Currency: USD' }));
    expect(screen.getByRole('button', { name: 'Currency: BRL' })).toBeTruthy();
    expect(window.localStorage.getItem('uwd:v1:preferences')).toContain('BRL');
  });

  it('shows the connecting demo connection instead of an unknown-connection dead end', () => {
    openDemo();
    fireEvent.click(screen.getByRole('button', { name: /Glacier Multisig/ }));
    expect(screen.getByText(/demo example of a connection still loading/)).toBeTruthy();
    expect(screen.queryByText('Unknown connection.')).toBeNull();
  });

  it('resets the demo back to the consolidated view with demo data on', () => {
    openDemo();
    fireEvent.click(screen.getByRole('button', { name: 'Demo: on' }));
    expect(screen.queryByText('Nova Cold Wallet')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Reset demo' }));
    expect(screen.getByRole('button', { name: 'Demo: on' })).toBeTruthy();
    expect(screen.getAllByText('Nova Cold Wallet').length).toBeGreaterThan(0);
    expect(screen.getByRole('heading', { name: 'Consolidated overview' })).toBeTruthy();
  });
});

describe('real EVM connection', () => {
  const connectFirst = async (p) => {
    render(<App />);
    announce(p);
    fireEvent.click(screen.getByRole('button', { name: 'Connect wallet' }));
    fireEvent.click(await screen.findByRole('button', { name: /^Connect Alpha Wallet$/ }));
  };

  it('requests accounts only on the explicit connect click and formats the native balance', async () => {
    const p = makeProvider('uuid-a', 'Alpha Wallet');
    await connectFirst(p);
    await waitFor(() => expect(screen.getByText('2')).toBeTruthy());
    const methods = p.provider.request.mock.calls.map((c) => c[0].method);
    expect(methods).toContain('eth_requestAccounts');
    expect(methods).toContain('eth_chainId');
    expect(methods).toContain('eth_getBalance');
  });

  it('does not tear down the listeners of an existing connection when another one is added', async () => {
    const a = makeProvider('uuid-a', 'Alpha Wallet');
    const b = makeProvider('uuid-b', 'Beta Wallet');
    render(<App />);
    announce(a);
    announce(b);
    fireEvent.click(screen.getByRole('button', { name: 'Connect wallet' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Connect Alpha Wallet' }));
    await waitFor(() => expect(a.provider.on).toHaveBeenCalled());

    fireEvent.click(screen.getByRole('button', { name: /Universal Wallet Dashboard/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Connect wallet' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Connect Beta Wallet' }));
    await waitFor(() => expect(b.provider.on).toHaveBeenCalled());

    expect(a.provider.removeListener).not.toHaveBeenCalled();
  });

  it('removes both listeners exactly once on disconnect and never persists the provider', async () => {
    const p = makeProvider('uuid-a', 'Alpha Wallet');
    await connectFirst(p);
    await waitFor(() => expect(p.provider.on).toHaveBeenCalledTimes(2));

    fireEvent.click(screen.getByRole('button', { name: /^Disconnect Alpha Wallet$/ }));
    expect(p.provider.removeListener).toHaveBeenCalledTimes(2);
    expect(p.provider.removeListener.mock.calls.map((c) => c[0]).sort())
      .toEqual(['accountsChanged', 'chainChanged']);

    const dump = JSON.stringify(window.localStorage);
    expect(dump).not.toContain('uuid-a');
    expect(dump.toLowerCase()).not.toContain('provider');
  });

  it('surfaces a refusal without breaking the demo dashboard', async () => {
    const p = makeProvider('uuid-a', 'Alpha Wallet');
    p.provider.request = vi.fn(async () => { throw new Error('User rejected the request.'); });
    await connectFirst(p);
    expect(await screen.findByRole('alert')).toHaveTextContent('User rejected the request.');
    fireEvent.click(screen.getByRole('button', { name: 'Consolidated view' }));
    expect(screen.getByText(/Known total:/)).toBeTruthy();
  });
});

describe('landing Bitcoin watch-only card', () => {
  it('routes the Bitcoin card to the exact same watch view as the top button', () => {
    render(<App />);
    fireEvent.click(screen.getByRole('button', { name: 'Watch a Bitcoin public address' }));
    expect(screen.getByRole('heading', { name: 'Watch public address' })).toBeTruthy();
    expect(screen.getByLabelText('Network family')).toBeTruthy();
  });

  it('reaches the identical watch view whether entered from the top button or the Bitcoin card', () => {
    const { unmount } = render(<App />);
    fireEvent.click(screen.getByRole('button', { name: 'Watch public address' }));
    const fromTopButton = screen.getByRole('heading', { name: 'Watch public address' }).outerHTML;
    unmount();

    render(<App />);
    fireEvent.click(screen.getByRole('button', { name: 'Watch a Bitcoin public address' }));
    const fromCard = screen.getByRole('heading', { name: 'Watch public address' }).outerHTML;

    expect(fromCard).toBe(fromTopButton);
  });

  it('keeps the Bitcoin card operable from the keyboard with an honest accessible name', () => {
    render(<App />);
    const bitcoinButton = screen.getByRole('button', { name: 'Watch a Bitcoin public address' });
    expect(bitcoinButton.tagName).toBe('BUTTON');
    bitcoinButton.focus();
    expect(document.activeElement).toBe(bitcoinButton);
    fireEvent.keyDown(bitcoinButton, { key: 'Enter', code: 'Enter' });
    fireEvent.click(bitcoinButton);
    expect(screen.getByRole('heading', { name: 'Watch public address' })).toBeTruthy();
  });

  it('leaves planned providers non-actionable while the Bitcoin card is a real button', () => {
    render(<App />);
    expect(screen.getByRole('button', { name: 'Watch a Bitcoin public address' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: /WalletConnect|Phantom|Litecoin|BSV|Solana/ })).toBeNull();
    expect(screen.getAllByText('planned')).toHaveLength(5);
  });
});

describe('watch-only', () => {
  it('rejects a malformed address before any network call', () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockResolvedValue({ ok: true, status: 200, json: async () => ({}) });
    render(<App />);
    fireEvent.click(screen.getByRole('button', { name: 'Watch public address' }));
    fireEvent.change(screen.getByLabelText('Public address'), { target: { value: 'not-an-address' } });
    fireEvent.click(screen.getByRole('button', { name: 'Add watched address' }));
    expect(screen.getByRole('alert')).toHaveTextContent(/does not look like a valid bitcoin address/);
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it('sends only the public address to the named provider and reports the source', async () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({ chain_stats: { funded_txo_sum: 150000000, spent_txo_sum: 50000000 } }),
    });
    render(<App />);
    fireEvent.click(screen.getByRole('button', { name: 'Watch public address' }));
    fireEvent.change(screen.getByLabelText('Public address'), {
      target: { value: '1A1zP1eP5QGefi2DMPTfTL5SLmv7DivfNa' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Add watched address' }));

    expect(await screen.findByText(/1 BTC/)).toBeTruthy();
    expect(screen.getByText(/via mempool.space/)).toBeTruthy();
    const [url, options] = fetchSpy.mock.calls[0];
    expect(url).toBe('https://mempool.space/api/address/1A1zP1eP5QGefi2DMPTfTL5SLmv7DivfNa');
    expect(Object.keys(options)).toEqual(['signal']);
  });

  it('shows a planned notice instead of a fabricated balance for families without a provider', async () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockResolvedValue({ ok: true, status: 200, json: async () => ({}) });
    render(<App />);
    fireEvent.click(screen.getByRole('button', { name: 'Watch public address' }));
    fireEvent.change(screen.getByLabelText('Network family'), { target: { value: 'solana' } });
    fireEvent.change(screen.getByLabelText('Public address'), {
      target: { value: '9WzDXwBbmkg8ZTbNMqUxvQRAyrZzDsGYdLVL9zYtAWWM' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Add watched address' }));

    expect(await screen.findByText(/no balance is fetched or invented/)).toBeTruthy();
    expect(screen.queryByText('Loading…')).toBeNull();
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it('reports a provider failure honestly and keeps the app usable', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValue({ ok: false, status: 429, json: async () => ({}) });
    render(<App />);
    fireEvent.click(screen.getByRole('button', { name: 'Watch public address' }));
    fireEvent.change(screen.getByLabelText('Public address'), {
      target: { value: '1A1zP1eP5QGefi2DMPTfTL5SLmv7DivfNa' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Add watched address' }));
    expect(await screen.findByRole('alert')).toHaveTextContent(/rate limit/);
  });

  it('restores watched addresses from storage and resolves them instead of loading forever', async () => {
    window.localStorage.setItem('uwd:v1:watchedAddresses', JSON.stringify([
      { id: 'watch-1', family: 'bitcoin', address: '1A1zP1eP5QGefi2DMPTfTL5SLmv7DivfNa', label: 'Watched vault' },
    ]));
    vi.spyOn(globalThis, 'fetch').mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({ chain_stats: { funded_txo_sum: 100000000, spent_txo_sum: 0 } }),
    });
    render(<App />);
    fireEvent.click(screen.getByRole('button', { name: 'Explore demo' }));
    fireEvent.click(screen.getAllByRole('button', { name: /Watched vault/ })[0]);
    expect(await screen.findByText(/1 BTC/)).toBeTruthy();
  });

  it('removes a watched address and returns to the consolidated view', () => {
    window.localStorage.setItem('uwd:v1:watchedAddresses', JSON.stringify([
      { id: 'watch-1', family: 'litecoin', address: 'LZ4bMcTiaLpZQyPHDvUZeVDXvbYnDT7NmM', label: 'LTC watch' },
    ]));
    render(<App />);
    fireEvent.click(screen.getByRole('button', { name: 'Explore demo' }));
    fireEvent.click(screen.getByRole('button', { name: /^Remove LTC watch$/ }));
    expect(screen.queryByText('LTC watch')).toBeNull();
    expect(window.localStorage.getItem('uwd:v1:watchedAddresses')).toBe('[]');
  });
});

describe('connection UI grouping', () => {
  it('renders each connect action as a sibling of the provider info, uniquely named per provider', async () => {
    const a = makeProvider('uuid-a', 'Alpha Wallet');
    const b = makeProvider('uuid-b', 'Beta Wallet');
    render(<App />);
    announce(a);
    announce(b);
    fireEvent.click(screen.getByRole('button', { name: 'Connect wallet' }));

    const btnA = await screen.findByRole('button', { name: 'Connect Alpha Wallet' });
    const btnB = screen.getByRole('button', { name: 'Connect Beta Wallet' });
    for (const btn of [btnA, btnB]) {
      const card = btn.closest('li');
      expect(card.className).toContain('provider-card');
      // Action button is a direct child of the card, not nested in the text block.
      expect(btn.parentElement).toBe(card);
      expect(card.querySelector('.info')).toBeTruthy();
    }
  });

  it('shows no connect button at all when no injected provider exists', () => {
    render(<App />);
    fireEvent.click(screen.getByRole('button', { name: 'Connect wallet' }));
    expect(screen.getByText('No EVM wallet extension was detected in this browser.')).toBeTruthy();
    expect(screen.queryByRole('button', { name: /^Connect / })).toBeNull();
  });

  it('does not list the legacy fallback twice when the same provider announced via EIP-6963', async () => {
    const p = makeProvider('uuid-a', 'Alpha Wallet');
    window.ethereum = p.provider;
    try {
      render(<App />);
      announce(p);
      fireEvent.click(screen.getByRole('button', { name: 'Connect wallet' }));
      expect(await screen.findAllByRole('button', { name: /^Connect / })).toHaveLength(1);
    } finally {
      delete window.ethereum;
    }
  });

  it('keeps the legacy fallback visible and labelled when it is a distinct provider', async () => {
    const announced = makeProvider('uuid-a', 'Alpha Wallet');
    const legacy = makeProvider('uuid-legacy', 'ignored').provider;
    window.ethereum = legacy;
    try {
      render(<App />);
      announce(announced);
      fireEvent.click(screen.getByRole('button', { name: 'Connect wallet' }));
      expect(await screen.findAllByRole('button', { name: /^Connect / })).toHaveLength(2);
      expect(screen.getByText('legacy fallback')).toBeTruthy();
    } finally {
      delete window.ethereum;
    }
  });

  it('disables Disconnect all when there is nothing real or watched to disconnect', async () => {
    render(<App />);
    fireEvent.click(screen.getByRole('button', { name: 'Explore demo' }));
    expect(screen.getByRole('button', { name: 'Disconnect all' })).toBeDisabled();

    window.localStorage.setItem('uwd:v1:watchedAddresses', JSON.stringify([
      { id: 'watch-1', family: 'litecoin', address: 'LZ4bMcTiaLpZQyPHDvUZeVDXvbYnDT7NmM', label: 'LTC watch' },
    ]));
    cleanup();
    render(<App />);
    fireEvent.click(screen.getByRole('button', { name: 'Explore demo' }));
    const btn = screen.getByRole('button', { name: 'Disconnect all' });
    expect(btn).toBeEnabled();
    fireEvent.click(btn);
    expect(screen.getByRole('button', { name: 'Disconnect all' })).toBeDisabled();
  });

  it('does not render planned providers or planned watch families as actionable buttons', () => {
    render(<App />);
    // Landing planned entries are informational list items, not buttons.
    expect(screen.queryByRole('button', { name: /WalletConnect|Phantom|Litecoin|BSV/ })).toBeNull();
    expect(screen.getAllByText('planned')).toHaveLength(5);
  });
});

describe('local data boundaries', () => {
  it('clear local data removes only uwd-owned keys', async () => {
    window.localStorage.setItem('site:theme', 'dark');
    window.localStorage.setItem('uwd:v1:watchedAddresses', JSON.stringify([
      { id: 'watch-1', family: 'bitcoin', address: '1A1zP1eP5QGefi2DMPTfTL5SLmv7DivfNa', label: 'Watched vault' },
    ]));
    vi.spyOn(globalThis, 'fetch').mockResolvedValue({ ok: true, status: 200, json: async () => ({ chain_stats: {} }) });

    render(<App />);
    fireEvent.click(screen.getByRole('button', { name: 'Explore demo' }));
    fireEvent.click(screen.getByRole('button', { name: 'Clear local data' }));

    expect(window.localStorage.getItem('site:theme')).toBe('dark');
    expect(window.localStorage.getItem('uwd:v1:watchedAddresses')).toBeNull();
    await waitFor(() => expect(screen.queryByText('Watched vault')).toBeNull());
  });

  it('recovers from corrupt stored preferences', () => {
    window.localStorage.setItem('uwd:v1:preferences', '{not json');
    render(<App />);
    fireEvent.click(screen.getByRole('button', { name: 'Explore demo' }));
    expect(screen.getByRole('button', { name: 'Currency: USD' })).toBeTruthy();
  });

  it('discloses the external data source in the privacy panel', () => {
    render(<App />);
    fireEvent.click(screen.getByRole('button', { name: 'Explore demo' }));
    fireEvent.click(screen.getByRole('button', { name: /Privacy/ }));
    expect(screen.getAllByText(/mempool.space/).length).toBeGreaterThan(0);
    expect(screen.getByText(/No account is requested until you click Connect/)).toBeTruthy();
  });
});
