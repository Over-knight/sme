import http from 'http';
import dns from 'dns';
import { promisify } from 'util';
// Promisify DNS functions
const resolveSrv = promisify(dns.resolveSrv);
// First check MongoDB SRV record availability
// This helps diagnose SRV resolution issues before hitting the server
async function checkMongoSrvRecord() {
    // Extract hostname from MONGO_URI environment variable
    const mongoUri = process.env.MONGO_URI || process.env.DATABASE_URL || '';
    const srvMatch = mongoUri.match(/mongodb\+srv:\/\/(.*)@([^\/]+)/);
    if (srvMatch && srvMatch[1]) {
        const hostname = srvMatch[1];
        const srvHostname = `_mongodb._tcp.${hostname}`;
        console.log(`Checking MongoDB SRV record: ${srvHostname}`);
        try {
            const records = await resolveSrv(srvHostname);
            console.log(`✅ MongoDB SRV record resolved successfully: Found ${records.length} targets`);
            checkServerHealth();
        }
        catch (err) {
            console.error(`⚠️ Cannot resolve MongoDB SRV record: ${err.message}`);
            console.log('This might explain connection issues. Check your MongoDB Atlas configuration.');
            // Continue with regular health check despite SRV error
            checkServerHealth();
        }
    }
    else {
        console.log('No MongoDB SRV connection string detected, skipping SRV check');
        checkServerHealth();
    }
}
// Check the server's health endpoint
function checkServerHealth() {
    const options = {
        hostname: process.env.HOST || 'localhost',
        port: parseInt(process.env.PORT || '10000', 10), // Parse port as number
        path: '/health',
        method: 'GET',
        timeout: 10000, // 10 seconds timeout
    };
    console.log(`Checking application health at http://${options.hostname}:${options.port}${options.path}`);
    const req = http.request(options, (res) => {
        let data = '';
        res.on('data', (chunk) => {
            data += chunk;
        });
        res.on('end', () => {
            try {
                const healthData = JSON.parse(data);
                console.log(`Health status: ${healthData.status}`);
                // Check database connection status
                const dbStatus = healthData.database?.status;
                console.log(`Database status: ${dbStatus || 'unknown'}`);
                // Pass health check even if database is not fully connected yet
                // This allows the container to start and retry connections
                if (res.statusCode === 200) {
                    console.log('✅ Health check passed');
                    process.exit(0);
                }
                else {
                    console.error(`❌ Health check failed with status: ${res.statusCode}`);
                    process.exit(1);
                }
            }
            catch (error) {
                console.error('Error parsing health check response:', error.message);
                process.exit(1);
            }
        });
    });
    req.on('error', (err) => {
        console.error(`❌ Health check error: ${err.message}`);
        process.exit(1);
    });
    req.on('timeout', () => {
        console.error('❌ Health check timed out');
        req.destroy();
        process.exit(1);
    });
    req.end();
}
// Start checks
checkMongoSrvRecord();
