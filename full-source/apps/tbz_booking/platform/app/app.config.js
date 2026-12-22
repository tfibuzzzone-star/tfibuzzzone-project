// Dynamic Expo config: app.json stays the source of truth. TBZ_WEB_BASE_URL (build time only) serves the web
// export from a sub-path, for example `/tbz-app` inside the WordPress plugin (platform/scripts/build-wp-plugin.mjs).
// Without the variable the build is unchanged.
module.exports = ({ config }) => {
  const baseUrl = process.env.TBZ_WEB_BASE_URL;
  if (!baseUrl) return config;
  return { ...config, experiments: { ...config.experiments, baseUrl: baseUrl.replace(/\/$/, '') } };
};
