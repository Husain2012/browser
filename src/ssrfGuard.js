const dns = require('dns').promises;
const net = require('net');
const { URL } = require('url');

/**
 * Checks whether an IPv4 or IPv6 address belongs to a private, loopback, or reserved range.
 */
function isPrivateIP(ip) {
  if (!net.isIP(ip)) return true;

  // Normalize IPv4-mapped IPv6 addresses (e.g. ::ffff:127.0.0.1)
  if (ip.startsWith('::ffff:')) {
    ip = ip.substring(7);
  }

  if (net.isIPv4(ip)) {
    const parts = ip.split('.').map(Number);
    const [a, b] = parts;

    if (a === 0) return true; // 0.0.0.0/8
    if (a === 10) return true; // 10.0.0.0/8
    if (a === 100 && b >= 64 && b <= 127) return true; // 100.64.0.0/10 (CGNAT)
    if (a === 127) return true; // 127.0.0.0/8 (Loopback)
    if (a === 169 && b === 254) return true; // 169.254.0.0/16 (Link-local / Cloud Metadata)
    if (a === 172 && b >= 16 && b <= 31) return true; // 172.16.0.0/12
    if (a === 192 && b === 0 && parts[2] === 0) return true; // 192.0.0.0/24
    if (a === 192 && b === 0 && parts[2] === 2) return true; // 192.0.2.0/24 (TEST-NET-1)
    if (a === 192 && b === 168) return true; // 192.168.0.0/16
    if (a === 198 && (b === 18 || b === 19)) return true; // 198.18.0.0/15
    if (a === 198 && b === 51 && parts[2] === 100) return true; // 198.51.100.0/24
    if (a === 203 && b === 0 && parts[2] === 113) return true; // 203.0.113.0/24
    if (a >= 224) return true; // Multicast & Reserved
    return false;
  }

  if (net.isIPv6(ip)) {
    const normalized = ip.toLowerCase();
    if (normalized === '::1' || normalized === '::') return true;
    if (normalized.startsWith('fc') || normalized.startsWith('fd')) return true; // Unique Local (fc00::/7)
    if (normalized.startsWith('fe80:')) return true; // Link-local
    if (normalized.startsWith('ff')) return true; // Multicast
    return false;
  }

  return true;
}

/**
 * Validates a target URL to prevent SSRF attacks.
 */
async function validateTargetUrl(rawUrl) {
  let parsed;
  try {
    parsed = new URL(rawUrl);
  } catch {
    throw new Error('Invalid URL format.');
  }

  if (!['http:', 'https:'].includes(parsed.protocol)) {
    throw new Error('Only HTTP and HTTPS protocols are permitted.');
  }

  const hostname = parsed.hostname.toLowerCase();
  if (
    hostname === 'localhost' ||
    hostname.endsWith('.localhost') ||
    hostname.endsWith('.local') ||
    hostname.endsWith('.internal')
  ) {
    throw new Error('Access to internal or local hostnames is blocked.');
  }

  // Direct IP check
  if (net.isIP(hostname)) {
    if (isPrivateIP(hostname)) {
      throw new Error('Access to private or reserved IP ranges is blocked.');
    }
    return parsed;
  }

  // DNS resolution check
  let records;
  try {
    records = await dns.lookup(hostname, { all: true });
  } catch {
    throw new Error(`Unable to resolve domain: ${hostname}`);
  }

  if (!records || records.length === 0) {
    throw new Error(`No DNS records found for: ${hostname}`);
  }

  for (const record of records) {
    if (isPrivateIP(record.address)) {
      throw new Error('Resolved IP points to a restricted internal network.');
    }
  }

  return parsed;
}

module.exports = {
  isPrivateIP,
  validateTargetUrl
};
