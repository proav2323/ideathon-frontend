// Thin API layer for the CropCycle AI backend.
// Endpoints follow the backend OpenAPI contract (v1.1.0).

// The backend sends CORS headers only for its own origin, so the browser never
// calls it directly. In dev and preview, Vite forwards /api-proxy to the
// backend. Set VITE_API_URL only when you host the frontend behind a proxy.
export const API_BASE = (import.meta.env.VITE_API_URL || '/api-proxy').replace(/\/$/, '');

// Some list endpoints return a plain array, others wrap it in an object.
export function asList(data, keys = []) {
  if (Array.isArray(data)) return data;
  if (data && typeof data === 'object') {
    for (const k of keys) if (Array.isArray(data[k])) return data[k];
  }
  return [];
}

export class ApiError extends Error {
  constructor(message, status = 0, data = null) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.data = data;
  }
}

function errorMessage(data, status) {
  let msg = data && typeof data === 'object' ? data.detail ?? data.message ?? data.error : data;
  if (Array.isArray(msg)) msg = msg.map((m) => m?.msg || JSON.stringify(m)).join('; ');
  if (msg && typeof msg === 'object') msg = JSON.stringify(msg);
  return msg || `Request failed (${status})`;
}

export async function request(path, { method = 'GET', body, token, form, signal } = {}) {
  const headers = {};
  if (token) headers.Authorization = `Bearer ${token}`;
  let payload;
  if (form) {
    payload = form;
  } else if (body !== undefined) {
    headers['Content-Type'] = 'application/json';
    payload = JSON.stringify(body);
  }
  let res;
  try {
    res = await fetch(`${API_BASE}${path}`, { method, headers, body: payload, signal });
  } catch (err) {
    if (err?.name === 'AbortError') throw err;
    throw new ApiError('Cannot reach the server. Check your internet connection.', 0);
  }
  const text = await res.text();
  let data = null;
  if (text) {
    try {
      data = JSON.parse(text);
    } catch {
      data = text;
    }
  }
  if (!res.ok) throw new ApiError(errorMessage(data, res.status), res.status, data);
  return data;
}

export function mediaUrl(url) {
  if (!url) return '';
  if (/^(https?:|data:|blob:)/.test(url)) return url;
  return `${API_BASE}${url.startsWith('/') ? '' : '/'}${url}`;
}

/* ---------------- Users & auth ---------------- */

// Send the Firebase ID token to the backend. The backend checks it and
// returns the phone number of the Firebase user.
export function verifyToken(token) {
  return request('/users/verify', { method: 'POST', body: { token } });
}

export function registerUser(token, payload) {
  return request('/users/signUp', {
    method: 'POST',
    body: {
      id_token: token,
      name: payload.name,
      role: payload.role || 'farmer',
      language: payload.language || 'en',
      village: payload.village || null,
      phone: payload.phone || null,
    },
  });
}

export function getMe(token) {
  return request('/users/me', { token });
}

export function updateMe(token, payload) {
  return request('/users/me', { method: 'PATCH', body: payload, token });
}

/* ---------------- Farms ---------------- */

export function addFarm(token, farm) {
  return request('/farms/add', { method: 'POST', token, body: farm });
}
export function getMyFarms(token) {
  return request('/farms/', { token }).then((d) => asList(d, ['farms', 'items', 'results']));
}
export function getAllFarms({ village, crop_type } = {}) {
  const q = new URLSearchParams();
  if (village) q.set('village', village);
  if (crop_type) q.set('crop_type', crop_type);
  const s = q.toString();
  return request(`/farms/all${s ? `?${s}` : ''}`);
}

/* ---------------- Diagnosis ---------------- */

export function uploadDiagnosis(token, { file, farm_id, crop_type, latitude, longitude, village, language }) {
  const form = new FormData();
  form.append('file', file, file.name || 'crop.jpg');
  if (farm_id) form.append('farm_id', farm_id);
  if (crop_type) form.append('crop_type', crop_type);
  if (latitude != null) form.append('latitude', String(latitude));
  if (longitude != null) form.append('longitude', String(longitude));
  if (village) form.append('village', village);
  form.append('language', language || 'en');
  return request('/diagnosis/upload', { method: 'POST', token, form });
}

export function listDiagnoses(token, { limit = 20, health_status, crop_type } = {}) {
  const q = new URLSearchParams();
  q.set('limit', String(limit));
  if (health_status) q.set('health_status', health_status);
  if (crop_type) q.set('crop_type', crop_type);
  return request(`/diagnosis?${q.toString()}`, { token }).then((d) => asList(d, ['diagnoses', 'scans', 'items', 'results']));
}

// GET /diagnosis/history/{farm_id} returns the scans of one farm.
export function getFarmHistory(farmId) {
  return request(`/diagnosis/history/${encodeURIComponent(farmId)}`).then((d) =>
    asList(d, ['diagnoses', 'history', 'scans', 'items', 'results'])
  );
}

// Recent scans of the signed-in user only.
// Source 1: the history route of each farm that belongs to the user.
// Source 2: GET /diagnosis, filtered on the user_id column of the scan row.
// Both lists are merged, without duplicates, newest first.
export async function listMyDiagnoses(token, userId, { limit = 20, health_status, crop_type } = {}) {
  if (!token || userId == null || userId === '') return [];
  const mine = String(userId);
  const [farmsRes, listRes] = await Promise.allSettled([
    getMyFarms(token),
    listDiagnoses(token, { limit: 200, health_status, crop_type }),
  ]);
  const farms = farmsRes.status === 'fulfilled' ? farmsRes.value.slice(0, 12) : [];
  const histRes = await Promise.allSettled(farms.map((f) => getFarmHistory(f.id)));
  const byId = new Map();
  for (const r of histRes) {
    if (r.status !== 'fulfilled' || !Array.isArray(r.value)) continue;
    for (const d of r.value) {
      if (!d) continue;
      // The farm belongs to the user. A row with a user_id must match it.
      if (d.user_id != null && String(d.user_id) !== mine) continue;
      byId.set(d.id ?? `${d.farm_id}-${d.created_at}`, d);
    }
  }
  if (listRes.status === 'fulfilled' && Array.isArray(listRes.value)) {
    for (const d of listRes.value) {
      if (!d || d.user_id == null) continue;
      if (String(d.user_id) !== mine) continue;
      const key = d.id ?? `${d.farm_id}-${d.created_at}`;
      if (!byId.has(key)) byId.set(key, d);
    }
  }
  return [...byId.values()]
    .filter((d) => !health_status || String(d.health_status || '').toLowerCase() === String(health_status).toLowerCase())
    .filter((d) => !crop_type || String(d.crop_type || '').toLowerCase() === String(crop_type).toLowerCase())
    .sort((a, b) => new Date(b.created_at || 0) - new Date(a.created_at || 0))
    .slice(0, limit);
}

export function getDiagnosis(id) {
  return request(`/diagnosis/${encodeURIComponent(id)}`);
}

/* ---------------- Residues ---------------- */

export function createResidue(residue) {
  return request('/residues/create', { method: 'POST', body: residue });
}

export function listResidues({ crop_type, health_status, include_past = false } = {}) {
  const q = new URLSearchParams();
  if (crop_type) q.set('crop_type', crop_type);
  if (health_status) q.set('health_status', health_status);
  q.set('include_past', include_past ? 'true' : 'false');
  return request(`/residues?${q.toString()}`).then((d) => asList(d, ['residues', 'items', 'results']));
}

export function getResidue(id) {
  return request(`/residues/${encodeURIComponent(id)}`);
}

export function matchBuyers(residueId, max_distance_km) {
  const q = new URLSearchParams();
  if (max_distance_km != null) q.set('max_distance_km', String(max_distance_km));
  const s = q.toString();
  return request(`/residues/${encodeURIComponent(residueId)}/matches${s ? `?${s}` : ''}`).then((d) =>
    asList(d, ['matches', 'buyers', 'results', 'items'])
  );
}

export function requestPickup(residueId, payload) {
  return request(`/residues/${encodeURIComponent(residueId)}/request`, { method: 'POST', body: payload });
}

/* ---------------- Buyers ---------------- */

export function listBuyers({ crop_type, buyer_type, health_status } = {}) {
  const q = new URLSearchParams();
  if (crop_type) q.set('crop_type', crop_type);
  if (buyer_type) q.set('buyer_type', buyer_type);
  if (health_status) q.set('health_status', health_status);
  const s = q.toString();
  return request(`/buyers${s ? `?${s}` : ''}`).then((d) => asList(d, ['buyers', 'items', 'results']));
}

export function nearbyBuyers({ latitude, longitude, radius_km = 60, crop_type, health_status } = {}) {
  const q = new URLSearchParams();
  q.set('latitude', String(latitude));
  q.set('longitude', String(longitude));
  q.set('radius_km', String(radius_km));
  if (crop_type) q.set('crop_type', crop_type);
  if (health_status) q.set('health_status', health_status);
  return request(`/buyers/nearby?${q.toString()}`).then((d) => asList(d, ['buyers', 'items', 'results']));
}

export function createBuyer(payload) {
  return request('/buyers/create', { method: 'POST', body: payload });
}

export function getBuyerRequests(buyerId) {
  return request(`/buyers/${encodeURIComponent(buyerId)}/requests`).then((d) =>
    asList(d, ['requests', 'matches', 'items', 'results'])
  );
}

export function updateMatchStatus(matchId, status) {
  return request(`/buyers/requests/${encodeURIComponent(matchId)}`, { method: 'PATCH', body: { status } });
}

/* ---------------- Officer & advisories ---------------- */

export function getOutbreaks(params = {}) {
  const q = new URLSearchParams();
  Object.entries(params).forEach(([k, v]) => {
    if (v !== undefined && v !== null && v !== '') q.set(k, String(v));
  });
  const s = q.toString();
  return request(`/officer/outbreaks${s ? `?${s}` : ''}`);
}

export function getClusters({ radius_km = 5, only_issues = false, days = 30 } = {}) {
  const q = new URLSearchParams();
  q.set('radius_km', String(radius_km));
  q.set('only_issues', only_issues ? 'true' : 'false');
  q.set('days', String(days));
  return request(`/officer/clusters?${q.toString()}`);
}

export function getOfficerStats() {
  return request('/officer/stats');
}

export function createAdvisory(token, payload) {
  return request('/officer/advisories', { method: 'POST', token, body: payload });
}

export function getAdvisories({ latitude, longitude, radius_km, crop_type } = {}) {
  const q = new URLSearchParams();
  if (latitude != null) q.set('latitude', String(latitude));
  if (longitude != null) q.set('longitude', String(longitude));
  if (radius_km != null) q.set('radius_km', String(radius_km));
  if (crop_type) q.set('crop_type', crop_type);
  const s = q.toString();
  return request(`/advisories${s ? `?${s}` : ''}`).then((d) => asList(d, ['advisories', 'items', 'results']));
}

/* ---------------- Weather ---------------- */

export function getWeather(latitude, longitude) {
  return request(`/weather?latitude=${latitude}&longitude=${longitude}`);
}

export function getPredictions(crop, latitude, longitude) {
  return request(`/weather/predictions?crop=${encodeURIComponent(crop)}&latitude=${latitude}&longitude=${longitude}`);
}

export function getTodayPrediction(crop, latitude, longitude) {
  return request(
    `/weather/todayPrediction?crop=${encodeURIComponent(crop)}&latitude=${latitude}&longitude=${longitude}`
  );
}

/* ---------------- Shared helpers ---------------- */

export function haversineKm(a, b) {
  if (!a || !b || a.lat == null || b.lat == null) return null;
  const R = 6371;
  const dLat = ((b.lat - a.lat) * Math.PI) / 180;
  const dLng = ((b.lng - a.lng) * Math.PI) / 180;
  const la1 = (a.lat * Math.PI) / 180;
  const la2 = (b.lat * Math.PI) / 180;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(la1) * Math.cos(la2) * Math.sin(dLng / 2) ** 2;
  return Math.round(2 * R * Math.asin(Math.sqrt(h)) * 10) / 10;
}

export function pickLang(value, lang = 'en') {
  if (value == null) return '';
  if (typeof value === 'string') return value;
  if (typeof value === 'number' || typeof value === 'boolean') return String(value);
  if (Array.isArray(value)) return value.map((v) => pickLang(v, lang)).filter(Boolean).join('\n');
  if (typeof value === 'object') {
    const aliases = {
      en: ['en', 'english', 'eng'],
      hi: ['hi', 'hindi', 'hin'],
      pa: ['pa', 'punjabi', 'pan', 'pb'],
      do: ['do', 'dogri', 'doi', 'dg'],
    };
    const keys = [...(aliases[lang] || []), ...aliases.en, 'default'];
    for (const k of keys) {
      if (value[k] != null) return pickLang(value[k], lang);
    }
    const first = Object.values(value).find((v) => v != null);
    return first != null ? pickLang(first, lang) : '';
  }
  return String(value);
}

export function toList(value, lang = 'en') {
  if (value == null) return [];
  if (Array.isArray(value)) {
    return value
      .map((v) => pickLang(v, lang))
      .flatMap((s) => String(s).split(/\n+/))
      .map((s) => s.replace(/^\s*(\d+[.)]|[-•*])\s*/, '').trim())
      .filter(Boolean);
  }
  const text = pickLang(value, lang);
  return String(text)
    .split(/\n+|(?:^|\s)\d+[.)]\s+/)
    .map((s) => s.replace(/^\s*[-•*]\s*/, '').trim())
    .filter(Boolean);
}

export function normalizeClusters(clustersData, outbreaksData) {
  const out = [];
  const clusters = clustersData?.clusters || (Array.isArray(clustersData) ? clustersData : []);
  for (const c of clusters) {
    const lat = c.latitude ?? c.lat ?? c.center_latitude ?? c.center_lat ?? c.center?.lat ?? c.center?.latitude ?? c.centroid?.latitude ?? c.centroid?.lat;
    const lng = c.longitude ?? c.lng ?? c.lon ?? c.center_longitude ?? c.center_lng ?? c.center?.lng ?? c.center?.lon ?? c.center?.longitude ?? c.centroid?.longitude ?? c.centroid?.lng;
    if (lat == null || lng == null) continue;
    const villages = Array.isArray(c.villages)
      ? c.villages.map((v) => (typeof v === 'string' ? v : v?.name || v?.village || '')).filter(Boolean)
      : null;
    out.push({
      id: c.id ?? `${lat}-${lng}`,
      lat: Number(lat),
      lng: Number(lng),
      village:
        c.village ?? c.village_name ?? c.name ?? c.location ?? c.primary_village ??
        (villages && villages.length ? villages.join(', ') : 'Village cluster'),
      cases: Number(c.case_count ?? c.cases ?? c.count ?? c.total_cases ?? c.scans ?? c.point_count ?? c.points ?? c.affected_count ?? 1),
      issue: c.dominant_issue ?? c.primary_issue ?? c.issue_name ?? c.disease ?? c.diagnosis_type ?? c.issue ?? 'Crop issue',
      severity: String(c.spread_risk ?? c.severity ?? c.max_severity ?? c.risk_level ?? 'medium').toLowerCase(),
      radiusKm: c.radius_km ?? clustersData?.radius_km ?? 5,
    });
  }
  if (!out.length && outbreaksData?.features?.length) {
    const groups = new Map();
    for (const f of outbreaksData.features) {
      const coords = f.geometry?.coordinates;
      if (!coords) continue;
      const lng = Number(coords[0]);
      const lat = Number(coords[1]);
      const p = f.properties || {};
      const village = p.village || p.village_name || 'Village';
      const issue = p.issue_name || p.disease || p.diagnosis_type || 'Crop issue';
      const severity = String(p.severity || 'medium').toLowerCase();
      const key = `${village}|${issue}`;
      const g = groups.get(key) || { latSum: 0, lngSum: 0, n: 0, village, issue, severity };
      g.latSum += lat;
      g.lngSum += lng;
      g.n += 1;
      if (severity === 'high') g.severity = 'high';
      groups.set(key, g);
    }
    for (const g of groups.values()) {
      out.push({
        id: `${g.village}-${g.issue}`,
        lat: g.latSum / g.n,
        lng: g.lngSum / g.n,
        village: g.village,
        cases: g.n,
        issue: g.issue,
        severity: g.severity,
        radiusKm: 5,
      });
    }
  }
  return out;
}

export function riskLevel(score) {
  const n = Number(score) || 0;
  if (n >= 65) return 'high';
  if (n >= 35) return 'medium';
  return 'low';
}
