#!/usr/bin/env ts-node

/**
 * Generate secure secrets for environment variables
 * Usage: ts-node generate-secrets.ts
 */

import crypto from 'crypto';

const generateSecret = (length = 32): string => {
  return crypto.randomBytes(length).toString('base64');
};

console.log('🔐 Generated secure secrets for your environment variables:\n');

console.log('JWT_SECRET=' + generateSecret(32));
console.log('JWT_REFRESH_SECRET=' + generateSecret(32));
console.log('COOKIE_SECRET=' + generateSecret(24));
console.log('SESSION_SECRET=' + generateSecret(32));

console.log('\n📋 Copy these values to your environment variables.');
console.log('🚨 Keep these secrets secure and never commit them to version control!');

