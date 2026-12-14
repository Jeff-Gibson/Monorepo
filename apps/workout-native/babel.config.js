module.exports = function (api) {
  api.cache(true);
  return {
    presets: ['babel-preset-expo'],
    // Reanimated's Babel plugin must be listed last. It workletizes the
    // drag animations used by the Slots step reorder list.
    plugins: ['react-native-reanimated/plugin'],
  };
};
