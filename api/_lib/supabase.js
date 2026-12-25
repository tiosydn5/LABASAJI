/**
 * LabaSaji Supabase REST API Helper (Zero-Dependency)
 * Connects securely from Vercel Serverless Functions using SUPABASE_SERVICE_ROLE_KEY.
 */

function getSupabaseConfig() {
  const url = (process.env.SUPABASE_URL || '').replace(/\/+$/, '');
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY || '';
  if (!url || !serviceKey) {
    throw new Error('SERVER_CONFIG_MISSING: SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY');
  }
  return { url, serviceKey };
}

async function supabaseRequest(tablePath, { method = 'GET', query = '', body = null, prefer = '' } = {}) {
  const { url, serviceKey } = getSupabaseConfig();
  const endpoint = `${url}/rest/v1/${tablePath}${query ? `?${query}` : ''}`;

  const headers = {
    apikey: serviceKey,
    Accept: 'application/json',
  };
  // Legacy JWT service_role keys require Authorization: Bearer; new sb_secret_ keys must only use apikey header
  if (!serviceKey.startsWith('sb_secret_')) {
    headers.Authorization = `Bearer ${serviceKey}`;
  }

  if (body !== null) {
    headers['Content-Type'] = 'application/json';
  }
  if (prefer) {
    headers.Prefer = prefer;
  }

  const response = await fetch(endpoint, {
    method,
    headers,
    body: body !== null ? JSON.stringify(body) : undefined,
  });

  const text = await response.text();
  let json = null;
  if (text) {
    try {
      json = JSON.parse(text);
    } catch {
      json = null;
    }
  }

  if (!response.ok) {
    const err = new Error(json?.message || `Supabase HTTP ${response.status}`);
    err.status = response.status;
    err.code = json?.code || null;
    throw err;
  }

  return json;
}

async function findLicenseByCode(code) {
  const encoded = encodeURIComponent(code);
  const rows = await supabaseRequest('licenses', {
    method: 'GET',
    query: `code=eq.${encoded}&select=*&limit=1`,
  });
  return Array.isArray(rows) && rows.length > 0 ? rows[0] : null;
}

async function findLicenseByMayarTxId(txId) {
  const encoded = encodeURIComponent(txId);
  const rows = await supabaseRequest('licenses', {
    method: 'GET',
    query: `mayar_tx_id=eq.${encoded}&select=*&limit=1`,
  });
  return Array.isArray(rows) && rows.length > 0 ? rows[0] : null;
}

async function getLicenseDevices(licenseId) {
  const encoded = encodeURIComponent(licenseId);
  const rows = await supabaseRequest('license_devices', {
    method: 'GET',
    query: `license_id=eq.${encoded}&select=id,device_id,device_name,last_seen_at,created_at&order=last_seen_at.desc`,
  });
  return Array.isArray(rows) ? rows : [];
}

function formatDevicePublic(row) {
  return {
    id: row.id,
    deviceId: row.device_id,
    deviceName: row.device_name,
    lastSeenAt: row.last_seen_at,
    createdAt: row.created_at,
  };
}

module.exports = {
  supabaseRequest,
  findLicenseByCode,
  findLicenseByMayarTxId,
  getLicenseDevices,
  formatDevicePublic,
};
