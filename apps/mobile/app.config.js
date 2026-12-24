const baseConfig = require('./app.json');

module.exports = () => {
  const apiKey = process.env.ANDROID_GOOGLE_MAPS_API_KEY?.trim();
  const basePlugins = Array.isArray(baseConfig.expo.plugins)
    ? [...baseConfig.expo.plugins]
    : [];

  if (apiKey) {
    basePlugins.push([
      'react-native-maps',
      {
        androidGoogleMapsApiKey: apiKey,
      },
    ]);
  }

  return {
    ...baseConfig.expo,
    plugins: basePlugins,
  };
};
