import { describe, it, expect, beforeEach } from 'vitest';
import {
  getPreferences,
  setPreferences,
  getWatchedAddresses,
  addWatchedAddress,
  removeWatchedAddress,
  clearAllDashboardData,
  defaultPreferences,
} from './dashboardStorage.js';

beforeEach(() => {
  window.localStorage.clear();
});

describe('preferences', () => {
  it('returns defaults when nothing is stored', () => {
    expect(getPreferences()).toEqual(defaultPreferences);
  });

  it('round-trips a partial preference update', () => {
    setPreferences({ currency: 'BRL' });
    expect(getPreferences().currency).toBe('BRL');
    expect(getPreferences().hideBalances).toBe(false);
  });

  it('recovers from corrupt JSON instead of throwing', () => {
    window.localStorage.setItem('uwd:v1:preferences', '{not-json');
    expect(() => getPreferences()).not.toThrow();
    expect(getPreferences()).toEqual(defaultPreferences);
  });
});

describe('watched addresses', () => {
  it('adds and removes an entry', () => {
    addWatchedAddress({ id: 'w1', family: 'bitcoin', address: '1A1z...', label: 'Demo' });
    expect(getWatchedAddresses()).toHaveLength(1);
    removeWatchedAddress('w1');
    expect(getWatchedAddresses()).toHaveLength(0);
  });

  it('replaces an entry with the same id instead of duplicating it', () => {
    addWatchedAddress({ id: 'w1', family: 'bitcoin', address: 'a' });
    addWatchedAddress({ id: 'w1', family: 'bitcoin', address: 'b' });
    expect(getWatchedAddresses()).toHaveLength(1);
    expect(getWatchedAddresses()[0].address).toBe('b');
  });
});

describe('clearAllDashboardData', () => {
  it('removes only uwd-owned keys and preserves unrelated host keys', () => {
    setPreferences({ currency: 'BRL' });
    addWatchedAddress({ id: 'w1', family: 'bitcoin', address: 'a' });
    window.localStorage.setItem('esthon-theme', 'dark');

    clearAllDashboardData();

    expect(getPreferences()).toEqual(defaultPreferences);
    expect(getWatchedAddresses()).toEqual([]);
    expect(window.localStorage.getItem('esthon-theme')).toBe('dark');
  });
});
