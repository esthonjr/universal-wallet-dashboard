export const walletDashboardStates = Object.freeze({
  DEMO: 'demo',
  EMPTY: 'empty',
  LOADING: 'loading',
  PARTIAL: 'partial',
  ERROR: 'error',
  STALE: 'stale',
  CURRENT: 'current',
});

// Connection lifecycle status (free text on the normalized model, but kept
// as a controlled vocabulary at the UI layer for consistent badges/copy).
export const connectionStatuses = Object.freeze({
  CONNECTED: 'connected',
  CONNECTING: 'connecting',
  WATCHING: 'watching',
  DEMO: 'demo',
  ERROR: 'error',
  DISCONNECTED: 'disconnected',
});
