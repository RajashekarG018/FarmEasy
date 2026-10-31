const { getDefaultConfig } = require('expo/metro-config');

const config = getDefaultConfig(__dirname);

// expo-sqlite's web worker imports a .wasm asset. Register the extension so
// Metro can resolve and serve it (only matters if the web target is used;
// native bundling never touches the web/web-worker tree).
config.resolver.assetExts.push('wasm');

module.exports = config;
