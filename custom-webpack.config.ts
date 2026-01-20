import type { Configuration } from 'webpack';

module.exports = {
  entry: { background: { import: 'src/background.ts', runtime: false } },
  output: {
    filename: (pathData) => {
      return pathData.chunk?.name === 'background' ? '[name].js' : '[name].[contenthash].js';
    },
  },
} as Configuration;
