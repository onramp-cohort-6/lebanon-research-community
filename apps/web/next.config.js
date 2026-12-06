import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), '../..');

/** @type {import('next').NextConfig} */
const nextConfig = {
  // Self-contained server for the Docker image; `next dev` ignores it
  output: 'standalone',
  outputFileTracingRoot: repoRoot,
};

export default nextConfig;
