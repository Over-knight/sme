import mongoose from 'mongoose';
import dns from 'dns';

// Set DNS resolution timeout to avoid long waits
dns.setDefaultResultOrder('ipv4first');

// Increase DNS lookup timeout
dns.setServers([
  '8.8.8.8', // Google DNS
  '1.1.1.1', // Cloudflare DNS
  ...dns.getServers(),
]);

let currentUri: string | null = null;
let connectionRetries = 0;
const MAX_RETRIES = 10;
const RETRY_INTERVAL = 10000; // 10 seconds

// Note: MONGO_URI is resolved inside connectDB function to ensure env vars are loaded

function formatMongoUri(uri: string): string {
  // Handle different MongoDB URI formats
  // If using MongoDB Atlas, make sure the URI is properly formatted
  if (uri.includes('mongodb+srv://')) {
    // For SRV records, ensure we have the right parameters
    const hasQueryParams = uri.includes('?');
    const baseUri = uri.split('?')[0]; // Get the URI without query params
    const queryParams = hasQueryParams ? uri.split('?')[1] : '';

    // Parse existing query params
    const params = new URLSearchParams(queryParams);

    // Add required parameters for SRV records if not present
    if (!params.has('retryWrites')) params.set('retryWrites', 'true');
    if (!params.has('w')) params.set('w', 'majority');
    if (!params.has('serverSelectionTimeoutMS')) params.set('serverSelectionTimeoutMS', '10000');

    return `${baseUri}?${params.toString()}`;
  }
  return uri;
}

// Check if MongoDB SRV record is resolvable
async function checkSrvRecord(uri: string): Promise<boolean> {
  if (!uri.includes('mongodb+srv://')) {
    return true; // Not using SRV, skip check
  }

  try {
    // Extract the hostname part from the SRV URI
    const srvMatch = uri.match(/mongodb\+srv:\/\/.*@([^/?]+)/);
    if (!srvMatch || !srvMatch[1]) return true;

    const hostname = srvMatch[1];
    const srvHostname = `_mongodb._tcp.${hostname}`;

    console.log(`🔍 Checking MongoDB SRV record: ${srvHostname}`);

    // Promise-based DNS resolution
    const resolveSrvPromise = () => {
      return new Promise<boolean>((resolve) => {
        dns.resolveSrv(srvHostname, (err, records) => {
          if (err) {
            console.warn(`⚠️ DNS SRV resolution failed: ${err.message}`);
            resolve(false);
          } else {
            console.log(`✅ SRV record resolved successfully: Found ${records.length} targets`);
            resolve(true);
          }
        });
      });
    };

    return await resolveSrvPromise();
  } catch (error) {
    console.error('⚠️ Error checking SRV record:', error);
    return false;
  }
}

// Try alternative connection if SRV fails
async function tryAlternativeConnection(uri: string): Promise<string | null> {
  if (!uri.includes('mongodb+srv://')) {
    return null; // Not an SRV URI
  }

  try {
    // Convert mongodb+srv:// to mongodb:// for direct connection
    // This is a fallback for when SRV resolution fails
    const match = uri.match(/mongodb\+srv:\/\/(.*@)([^/?]+)([/?].*)?/);
    if (!match) return null;

    const [, auth, hostname, rest] = match;
    const hostnameWithoutPort = hostname.split(':')[0];

    // First try to resolve the hostname to get its IP
    const resolveHostname = () => {
      return new Promise<string[]>((resolve) => {
        dns.resolve4(hostnameWithoutPort, (err, addresses) => {
          if (err || !addresses.length) {
            console.warn(`⚠️ Could not resolve hostname ${hostnameWithoutPort}: ${err?.message}`);
            resolve([]);
          } else {
            console.log(`✅ Resolved ${hostnameWithoutPort} to: ${addresses[0]}`);
            resolve(addresses);
          }
        });
      });
    };

    const addresses = await resolveHostname();
    if (!addresses.length) return null;

    // Create a direct connection URI with the first IP
    const directUri = `mongodb://${auth}${addresses[0]}:27017${rest || ''}`;
    console.log(`🔄 Created fallback direct URI: ${directUri.replace(/\/\/.*@/, '//**:**@')}`);
    return directUri;
  } catch (error) {
    console.error('⚠️ Error creating alternative connection:', error);
    return null;
  }
}

export async function connectDB(uri?: string): Promise<void> {
  // Resolve MONGO_URI inside the function to ensure env vars are loaded
  const MONGO_URI = process.env.MONGO_URI || process.env.DATABASE_URL;

  if (!MONGO_URI && !uri) {
    console.error(
      '❌ MongoDB connection string is required. Set MONGO_URI or DATABASE_URL environment variable.',
    );
    throw new Error('MongoDB connection string is required');
  }

  const rawUri = uri || MONGO_URI || 'mongodb://localhost:27017/nithub';
  let connectUri = formatMongoUri(rawUri);

  // If already connected to a different URI, disconnect first
  if (mongoose.connection.readyState === 1) {
    if (currentUri !== connectUri) {
      await mongoose.disconnect();
      currentUri = null;
    } else {
      return; // Already connected to the correct URI
    }
  }

  // Check if SRV record is resolvable
  if (connectUri.includes('mongodb+srv://')) {
    const srvResolvable = await checkSrvRecord(connectUri);

    if (!srvResolvable) {
      console.warn('⚠️ MongoDB SRV record could not be resolved, trying alternative connection...');
      const alternativeUri = await tryAlternativeConnection(connectUri);

      if (alternativeUri) {
        console.log('ℹ️ Using direct connection instead of SRV');
        connectUri = alternativeUri;
      }
    }
  }

  try {
    console.log('🔄 Connecting to MongoDB...');
    await mongoose.connect(connectUri, {
      bufferCommands: false,
      // Enhanced connection options for better reliability
      maxPoolSize: 10, // Maintain up to 10 socket connections
      serverSelectionTimeoutMS: 15000, // Keep trying to send operations for 15 seconds
      socketTimeoutMS: 45000, // Close sockets after 45 seconds of inactivity
      family: 4, // Use IPv4, skip trying IPv6
      retryWrites: true,
      w: 'majority',
    });
    currentUri = connectUri;
    connectionRetries = 0;
    console.log(`✅ MongoDB Connected: ${connectUri.replace(/\/\/.*@/, '//**:**@')}`); // Hide credentials in logs

    // Handle connection events
    mongoose.connection.on('error', (err) => {
      console.error('❌ MongoDB connection error:', err.message);
    });

    mongoose.connection.on('disconnected', () => {
      console.log('⚠️ MongoDB disconnected');
    });

    mongoose.connection.on('reconnected', () => {
      console.log('✅ MongoDB reconnected');
    });

    // Graceful shutdown
    const gracefulShutdown = async () => {
      try {
        await mongoose.connection.close();
        console.log('📴 MongoDB connection closed through app termination');
      } catch (error) {
        console.error('❌ Error during MongoDB shutdown:', error);
      }
    };

    process.on('SIGINT', gracefulShutdown);
    process.on('SIGTERM', gracefulShutdown);
  } catch (error: any) {
    console.error(`❌ MongoDB connection error: ${error.message}`);

    // In production, retry connection instead of exiting immediately
    if (process.env.NODE_ENV === 'production' && connectionRetries < MAX_RETRIES) {
      connectionRetries++;
      console.log(
        `🔄 Retrying connection (${connectionRetries}/${MAX_RETRIES}) in ${RETRY_INTERVAL / 1000} seconds...`,
      );
      setTimeout(() => connectDB(uri), RETRY_INTERVAL);
    } else if (process.env.NODE_ENV === 'production') {
      console.error(`❌ Failed to connect to MongoDB after ${MAX_RETRIES} attempts`);
      // In production, don't exit the process, let the application continue running
      // with limited functionality
    } else {
      // In development/test, exit the process
      process.exit(1);
    }
    throw error;
  }
}

// Health check function
export const checkDBHealth = (): { status: string; message: string; readyState: number } => {
  const state = mongoose.connection.readyState;
  const states: { [key: number]: { status: string; message: string } } = {
    0: { status: 'disconnected', message: 'Database is disconnected' },
    1: { status: 'connected', message: 'Database is connected' },
    2: { status: 'connecting', message: 'Database is connecting' },
    3: { status: 'disconnecting', message: 'Database is disconnecting' },
  };

  const result = states[state] || { status: 'unknown', message: 'Unknown database state' };
  return { ...result, readyState: state };
};

// Get database connection info
export const getDBInfo = () => {
  return {
    currentUri: currentUri ? currentUri.replace(/\/\/.*@/, '//**:**@') : null,
    readyState: mongoose.connection.readyState,
    host: mongoose.connection.host,
    name: mongoose.connection.name,
  };
};
