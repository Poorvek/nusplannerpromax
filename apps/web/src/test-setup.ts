import 'fake-indexeddb/auto';

// Tests never use the network: a slow NUSMods would make them fail. Tests that need an answer stub their own.
globalThis.fetch = () => Promise.reject(new TypeError('No network in tests'));
