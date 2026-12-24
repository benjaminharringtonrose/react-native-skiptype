// The docs site serves the web version from a folder, so it needs to know its address.
module.exports = ({ config }) => ({
  ...config,
  ...(process.env.WEB_BASE_URL && { experiments: { baseUrl: process.env.WEB_BASE_URL } }),
});
