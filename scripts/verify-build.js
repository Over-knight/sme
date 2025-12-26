#!/usr/bin/env node

// Build verification script
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { createRequire } from 'module';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const require = createRequire(import.meta.url);

console.log('🔍 Verifying build...');

// Resolve dist directory
const distPath = path.join(__dirname, '..', 'dist');
if (!fs.existsSync(distPath)) {
  console.error('❌ Build verification failed: dist directory not found');
  process.exit(1);
}

// Check if main index.js exists
const mainFile = path.join(distPath, 'index.js');
if (!fs.existsSync(mainFile)) {
  console.error('❌ Build verification failed: dist/index.js not found');
  process.exit(1);
}

// Check if package.json main field points to an existing file
const packageJson = require('../package.json');
const expectedMain = path.join(__dirname, '..', packageJson.main);
if (!fs.existsSync(expectedMain)) {
  console.error(`❌ Build verification failed: ${packageJson.main} not found`);
  process.exit(1);
}

// Check Google auth controller exists
const authGooglePath = path.join(distPath, 'controllers', 'authGoogle.js');
if (!fs.existsSync(authGooglePath)) {
  console.error('❌ Build verification failed: dist/controllers/authGoogle.js not found');
  process.exit(1);
}

console.log('✅ Google auth controller found');

console.log('✅ Build verification passed');
console.log('📦 Build is ready for deployment');
