// Metro (SDK 52+) detecta el monorepo solo: observa la raíz y resuelve node_modules hoisted.
// @app/shared se consume como fuente TypeScript (symlink de workspaces).
const { getDefaultConfig } = require('expo/metro-config');

module.exports = getDefaultConfig(__dirname);
