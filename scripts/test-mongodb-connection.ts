#!/usr/bin/env ts-node

/**
 * Test MongoDB Connection
 *
 * This script verifies if the MongoDB connection string is valid and can connect
 * to the MongoDB Atlas cluster. It's useful for troubleshooting deployment issues.
 *
 * Usage:
 *   ts-node scripts/test-mongodb-connection.ts [connection-string]
 *
 * If connection-string is not provided, it will use MONGO_URI or DATABASE_URL from environment.
 */

import mongoose from 'mongoose';
import dns from 'dns';
import { promisify } from 'util';

// Set DNS resolution options
dns.setDefaultResultOrder('ipv4first');

// Promisify DNS functions
const resolveSrv = promisify(dns.resolveSrv);
const resolve4 = promisify(dns.resolve4);

// Set higher connection timeout
const connectionTimeout = 15000;

async function testConnection(uri: string | undefined) {
  if (!uri) {
    console.error('❌ No MongoDB connection string provided');
    console.log('Usage: ts-node scripts/test-mongodb-connection.ts [connection-string]');
    console.log('Or set MONGO_URI or DATABASE_URL environment variable');
    process.exit(1);
  }

  // Mask password in logs
  const maskedUri = uri.replace(/\/\/(.*):(.*)@/, '//***:***@');
  console.log(`🔍 Testing MongoDB connection to: ${maskedUri}`);

  // Check if this is an SRV record
  if (uri.includes('mongodb+srv://')) {
    console.log('ℹ️ Using SRV connection string');

    // Extract hostname
    const srvMatch = uri.match(/mongodb\+srv:\/\/(.*)@([^\/\?]+)/);
    if (srvMatch && srvMatch[2]) {
      const hostname = srvMatch[2];
      const srvHostname = `_mongodb._tcp.${hostname}`;

      try {
        console.log(`🔍 Testing SRV resolution for: ${srvHostname}`);
        const records = await resolveSrv(srvHostname);
        console.log(`✅ SRV record resolved successfully: Found ${records.length} targets`);
        records.forEach((record, i) => {
          console.log(
            `   ${i + 1}. ${record.name} (${record.priority}, ${record.weight}, ${record.port})`,
          );
        });
      } catch (error: any) {
        console.error(`❌ SRV resolution failed: ${error.message}`);

        // Try to resolve the hostname directly
        try {
          console.log(`🔍 Trying to resolve hostname: ${hostname}`);
          const addresses = await resolve4(hostname);
          console.log(`✅ Hostname resolved to: ${addresses.join(', ')}`);

          // Suggest a direct connection string
          const directUri = uri
            .replace('mongodb+srv://', 'mongodb://')
            .replace(hostname, `${addresses[0]}:27017`);
          console.log(
            `💡 Try using direct connection: ${directUri.replace(/\/\/(.*):(.*)@/, '//***:***@')}`,
          );
        } catch (err: any) {
          console.error(`❌ Hostname resolution failed: ${err.message}`);
        }

        console.log('\n⚠️ DEPLOYMENT SUGGESTIONS:');
        console.log('1. Check your MongoDB Atlas network access settings');
        console.log(
          '   - Make sure your deployment IP is in the allowed list, or use 0.0.0.0/0 for testing',
        );
        console.log('2. Check your MongoDB Atlas database user credentials');

        console.log(
          '4. If using MongoDB Atlas free tier, ensure the cluster is active (they sleep after inactivity)',
        );
      }
    }
  }

  try {
    console.log('\n🔄 Attempting database connection...');
    await mongoose.connect(uri, {
      serverSelectionTimeoutMS: connectionTimeout,
      socketTimeoutMS: connectionTimeout,
      connectTimeoutMS: connectionTimeout,
      maxPoolSize: 10,
      family: 4,
    } as mongoose.ConnectOptions); // Cast to ConnectOptions

    console.log('✅ MongoDB connection successful!');

    // Print connection details
    console.log(`📊 Connection details:`);
    console.log(`   Host: ${mongoose.connection.host}`);
    console.log(`   Port: ${mongoose.connection.port}`);
    console.log(`   Database: ${mongoose.connection.db.databaseName}`);

    // List collections to verify further
    console.log('\n📋 Available collections:');
    const collections = await mongoose.connection.db.listCollections().toArray();
    if (collections.length === 0) {
      console.log('   No collections found (empty database)');
    } else {
      collections.forEach((collection) => {
        console.log(`   - ${collection.name}`);
      });
    }

    await mongoose.disconnect();
    console.log('\n👍 Connection test complete - Everything looks good!');
    process.exit(0);
  } catch (error: any) {
    console.error(`\n❌ MongoDB connection failed: ${error.message}`);

    if (error.message.includes('ENOTFOUND') || error.message.includes('ETIMEDOUT')) {
      console.log('\n⚠️ NETWORK ISSUES DETECTED:');
      console.log('1. Check your network connectivity');
      console.log('2. Ensure MongoDB Atlas IP whitelist includes your deployment IP');
      console.log('3. Check if there are any firewalls blocking the connection');
    } else if (error.message.includes('Authentication failed')) {
      console.log('\n⚠️ AUTHENTICATION ISSUES DETECTED:');
      console.log('1. Check your username and password in the connection string');
      console.log('2. Verify the database user exists and has proper permissions');
      console.log("3. Make sure you're connecting to the right database");
    } else if (error.message.includes('TopologyDescription')) {
      console.log('\n⚠️ MONGODB SERVER SELECTION ISSUES:');
      console.log('1. Your MongoDB Atlas cluster might be hibernating (free tier)');
      console.log('2. There might be an outage or maintenance on MongoDB Atlas');
      console.log('3. The MongoDB Atlas region might have connectivity issues');
    }

    console.log('\n💡 Try these solutions:');
    console.log('1. Double-check your connection string format');

    console.log('3. Test connectivity to MongoDB Atlas from your local machine');

    process.exit(1);
  }
}

// Get connection string from command line or environment
const connectionString = process.argv[2] || process.env.MONGO_URI || process.env.DATABASE_URL;

testConnection(connectionString);
