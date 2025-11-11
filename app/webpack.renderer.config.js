const rules = require('./webpack.rules');

// Don't add CSS rules here - they're already in webpack.rules.js

module.exports = {
  // Put your normal webpack config below here
  module: {
    rules,
  },
  resolve: {
    extensions: ['.js', '.ts', '.jsx', '.tsx', '.css'],
  },
};