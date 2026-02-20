// metro.config.js
const { getDefaultConfig } = require('expo/metro-config');

const defaultConfig = getDefaultConfig(__dirname);

// Add 'cjs' so Metro can find .cjs files (fixes the @firebase/logger error)
defaultConfig.resolver.sourceExts.push('cjs');

module.exports = defaultConfig;