// EIP-6963 discovery + legacy EIP-1193 (window.ethereum) fallback.
// No accounts are requested here. This module performs passive discovery only. Account access
// happens exclusively through connectProvider(), which must be called from
// an explicit user gesture (e.g. an onClick handler).

const ANNOUNCE_EVENT = 'eip6963:announceProvider';
const REQUEST_EVENT = 'eip6963:requestProvider';

// Starts EIP-6963 discovery. Calls onProvider(detail) for every distinct
// provider (deduped by info.uuid; duplicate announcements are ignored).
// Returns a cleanup function that removes the listener.
export const startEip6963Discovery = (onProvider) => {
  const seen = new Set();
  const handleAnnounce = (event) => {
    const detail = event?.detail;
    if (!detail?.info?.uuid || seen.has(detail.info.uuid)) {
      return;
    }
    seen.add(detail.info.uuid);
    onProvider(detail);
  };

  window.addEventListener(ANNOUNCE_EVENT, handleAnnounce);
  window.dispatchEvent(new Event(REQUEST_EVENT));

  return () => window.removeEventListener(ANNOUNCE_EVENT, handleAnnounce);
};

// Detects the legacy injected provider (window.ethereum) as a distinct,
// lower-priority fallback for wallets that do not yet support EIP-6963.
export const detectLegacyProvider = () => {
  if (typeof window === 'undefined' || !window.ethereum) {
    return null;
  }
  return {
    info: {
      uuid: 'legacy-window-ethereum',
      name: window.ethereum.isMetaMask ? 'MetaMask (legacy)' : 'Injected wallet (legacy)',
      icon: null,
      rdns: 'legacy.window.ethereum',
    },
    provider: window.ethereum,
    legacy: true,
  };
};

// Requests accounts. MUST only be invoked from a user gesture (click).
export const connectProvider = async (providerDetail) => {
  const accounts = await providerDetail.provider.request({ method: 'eth_requestAccounts' });
  return accounts || [];
};

// Passive read of already-authorized accounts. Never triggers a permission
// prompt; safe to call on mount/refresh.
export const readAuthorizedAccounts = async (providerDetail) => {
  try {
    return (await providerDetail.provider.request({ method: 'eth_accounts' })) || [];
  } catch {
    return [];
  }
};

export const readChainId = (providerDetail) => (
  providerDetail.provider.request({ method: 'eth_chainId' })
);

export const readNativeBalance = (providerDetail, address) => (
  providerDetail.provider.request({ method: 'eth_getBalance', params: [address, 'latest'] })
);

// Subscribes to accountsChanged/chainChanged and returns a single cleanup
// function that removes both listeners. Call it on disconnect or unmount.
export const subscribeToProviderEvents = (providerDetail, { onAccountsChanged, onChainChanged }) => {
  const provider = providerDetail.provider;
  const handleAccounts = (accounts) => onAccountsChanged?.(accounts || []);
  const handleChain = (chainId) => onChainChanged?.(chainId);

  provider.on?.('accountsChanged', handleAccounts);
  provider.on?.('chainChanged', handleChain);

  return () => {
    provider.removeListener?.('accountsChanged', handleAccounts);
    provider.removeListener?.('chainChanged', handleChain);
  };
};
