# Universal Wallet Dashboard

A local-first, read-only dashboard for exploring a portfolio across Ethereum, Base, Polygon, Solana, Bitcoin, Litecoin, and BSV. Use fictional demo data, connect a real EVM wallet extension, or watch a public Bitcoin address.

## Safety boundary

The application provides no custody, signing, transactions, or seed-phrase handling. Real EVM connections request accounts only after an explicit click and use read-only RPC methods.

## Features

- Discover EIP-6963 providers with a legacy EIP-1193 fallback
- Connect detected EVM wallets directly from the landing page
- Turn off demo data automatically after a successful real connection
- Watch a public Bitcoin address through mempool.space
- Consolidate known and unquoted balances across supported networks
- Keep preferences and watched addresses in namespaced local storage
- Clear only the application's own local data
- Provide accessible table equivalents for portfolio charts

## Local development

```sh
npm install
npm run dev -- --host 127.0.0.1 --port 4311
npm test
npm run lint
npm run build
```

## Architecture

- `src/domain`: normalized wallet, account, network, and balance models
- `src/fixtures`: fictional demo portfolio and data-state examples
- `src/adapters`: provider discovery, Bitcoin watch-only lookup, and address validation
- `src/storage`: versioned local-storage layer under the `uwd:` namespace
- `src/App.jsx`: landing page, connections, portfolio views, charts, and watch-only flow

## Real integrations

- **EVM:** EIP-6963 provider discovery with a separate legacy EIP-1193 fallback. Account access requires an explicit click.
- **Bitcoin watch-only:** public-address balance lookup through `https://mempool.space/api/address/{address}`. Only the public address is sent.
- **Litecoin, BSV, Solana, WalletConnect, and Phantom:** shown as planned when no real integration exists. No balance is invented.

## Live version

https://esthon.com/universal-wallet-dashboard/

## Static publication

Vite uses a relative base, so the production output can be hosted safely below `/universal-wallet-dashboard/`.
