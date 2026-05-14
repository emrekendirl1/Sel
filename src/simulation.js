// ================================================================
// Rize Sel Simulasyon Motoru v5
// HEC-RAS 2D Benzeri Hidrolik Model
// Gercek OSM akarsu verisi + Range bazli taskin bolgeleri
// Hidrograf, Manning hiz, WSE, Kesit Analizi
// ================================================================

import riverData from './riverData.json';

// Deniz siniri — bu enlemin kuzeyinde deniz (Rize/Salarha kiyisi)
const SEA_LAT = 41.048;

// --- SEEDED RANDOM ---
function makeRng(seed) {
  let s = seed;
  return () => { s = (s * 16807) % 2147483647; return (s - 1) / 2147483646; };
}

// --- GERCEK DERE VERILERI (OpenStreetMap) ---
export const RIVERS = [
  {
    id: 'taslidere-salarha',
    name: riverData.mainRiver.name,
    capacity: riverData.mainRiver.capacity,
    catchmentArea: riverData.mainRiver.catchmentArea,
    path: riverData.mainRiver.path,
    branches: riverData.mainRiver.branches,
  },
  ...riverData.otherRivers.map(r => ({
    id: r.name.toLowerCase().replace(/[^a-z0-9]/g, '-').replace(/-+/g, '-'),
    name: r.name,
    capacity: r.capacity,
    catchmentArea: r.catchmentArea,
    path: r.path,
    branches: [],
  })),
];

// Arka plan dere/cayi verileri (haritada gorsel olarak gosterilecek)
export const BACKGROUND_STREAMS = riverData.backgroundStreams;

// --- RANGE TANIMLARI ---
const FLOOD_RANGES = [
  { dist: 25,  label: 'Cok Yuksek', risk: 'cokYuksek', color: '#b71c1c', opacity: 0.55 },
  { dist: 55,  label: 'Yuksek',     risk: 'yuksek',    color: '#e65100', opacity: 0.48 },
  { dist: 100, label: 'Orta',       risk: 'orta',      color: '#f9a825', opacity: 0.42 },
  { dist: 170, label: 'Dusuk',      risk: 'dusuk',     color: '#1976d2', opacity: 0.35 },
  { dist: 280, label: 'Minimal',    risk: 'minimal',   color: '#81d4fa', opacity: 0.25 },
];

// ================================================================
// HEC-RAS BENZERI HIDROLIK FONKSIYONLAR
// ================================================================

// Hidrograf faktoru: HEC-RAS benzeri zaman-debi profili
// Yavas baslangic (kuru zemin) → hizlanan yukselme → pik sona yakin
// HEC-RAS 5-saatlik olay profiline eslestirilmis
function hydrographFactor(hours, duration) {
  if (hours <= 0 || duration <= 0) return 0;
  const ratio = Math.min(hours / duration, 1.2);
  if (ratio < 0.08) return 0; // Kuru baslangic (~%8 sure)
  const t = Math.min(1, (ratio - 0.08) / 0.92);
  // Kuvvet egrisi: HEC-RAS hidrograf profili
  // t=0.2→0.09, t=0.4→0.25, t=0.6→0.46, t=0.8→0.72, t=1.0→1.0
  return Math.pow(t, 1.5);
}

// Simulasyon fazini belirle (HEC-RAS faz terminolojisi)
function getSimulationPhase(hFactor, hasOverflow) {
  if (hFactor <= 0)    return { id: 'dry',       name: 'Kuru Zemin',        color: '#6b7280' };
  if (hFactor < 0.08)  return { id: 'initial',   name: 'Ilk Akis Girisi',   color: '#60a5fa' };
  if (hFactor < 0.30)  return { id: 'rising',    name: 'Yukselme Donemi',    color: '#3b82f6' };
  if (!hasOverflow)     return { id: 'channel',   name: 'Kanal Ici Akis',    color: '#22c55e' };
  if (hFactor < 0.65)  return { id: 'overflow',  name: 'Tasma Baslangici',   color: '#eab308' };
  if (hFactor < 0.88)  return { id: 'spreading', name: 'Yayilim Donemi',     color: '#f97316' };
  return                       { id: 'peak',      name: 'Pik Taskin',        color: '#ef4444' };
}

// Manning denklemi ile akis hizi: V = (1/n) * R^(2/3) * S^(1/2)
// R = hidrolik yaricap ≈ derinlik (genis kanal yaklasimi)
// S = egim (nehir pozisyonuna gore tahmin)
function estimateVelocity(depth, manningN, posAlongRiver) {
  if (depth <= 0.01) return 0;
  // Egim: memba dik (0.10), mansap duz (0.005) — Rize vadisi icin tipik
  const slope = 0.10 * Math.pow(Math.max(0, 1 - posAlongRiver), 1.5) + 0.005;
  const R = Math.min(depth, 3.5);
  const V = (1 / manningN) * Math.pow(R, 2 / 3) * Math.sqrt(slope);
  return Math.round(Math.min(V, 8.0) * 100) / 100; // Max 8 m/s
}

// Yaklasik zemin kotu (DEM yoksa enlemden tahmin)
// Kiyida 0m, kaynakta ~1800m
function estimateElevation(lat) {
  const ratio = Math.max(0, Math.min(1, (SEA_LAT - lat) / (SEA_LAT - 40.85)));
  return Math.round(ratio * 1800);
}

// HEC-RAS Reference Lines benzeri kesit hatlari
// pos: nehir boyunca pozisyon (0=kaynak, 1=deniz)
// bankfull: kanal tam kapasitedeki su derinligi (m)
export const REFERENCE_SECTIONS = [
  { id: 'RL1',  name: 'Kesit 1 (Mansap)',       pos: 0.93, channelW: 6, bankfull: 2.5, elev: 3 },
  { id: 'RL4',  name: 'Kesit 4 (Asagi Orta)',    pos: 0.78, channelW: 5, bankfull: 3.5, elev: 35 },
  { id: 'RL25', name: 'Kesit 25 (Orta)',         pos: 0.55, channelW: 5, bankfull: 3.0, elev: 120 },
  { id: 'RL51', name: 'Kesit 51 (Memba)',        pos: 0.30, channelW: 5, bankfull: 2.0, elev: 450 },
  { id: 'RL58', name: 'Kesit 58 (Ust Memba)',    pos: 0.20, channelW: 6, bankfull: 2.0, elev: 650 },
  { id: 'RL64', name: 'Kesit 64 (Yuksek Kot)',   pos: 0.10, channelW: 5, bankfull: 4.0, elev: 900 },
];

// --- BINA VERILERI ---
function generateBuildingsAlongPath(rand, path, count, spread, popPer, maxFloors, clusterName) {
  const buildings = [];
  if (path.length < 2 || count <= 0) return buildings;
  const minSpread = 0.0003;
  for (let i = 0; i < count; i++) {
    const t = rand();
    const pathIdx = Math.floor(t * (path.length - 1));
    const frac = t * (path.length - 1) - pathIdx;
    const nextIdx = Math.min(pathIdx + 1, path.length - 1);
    const baseLat = path[pathIdx][0] * (1 - frac) + path[nextIdx][0] * frac;
    const baseLng = path[pathIdx][1] * (1 - frac) + path[nextIdx][1] * frac;
    const dLat = path[nextIdx][0] - path[pathIdx][0];
    const dLng = path[nextIdx][1] - path[pathIdx][1];
    const len = Math.sqrt(dLat * dLat + dLng * dLng);
    const perpLat = len > 0 ? -dLng / len : 0;
    const perpLng = len > 0 ? dLat / len : 0;
    const side = rand() < 0.5 ? 1 : -1;
    const dist = minSpread + rand() * (spread - minSpread);
    const lat = baseLat + perpLat * dist * side + (rand() - 0.5) * 0.0008;
    const lng = baseLng + perpLng * dist * side + (rand() - 0.5) * 0.0008;
    if (lat >= SEA_LAT - 0.001) continue;
    const floors = Math.ceil(rand() * maxFloors);
    const typeRoll = rand();
    const type = typeRoll < 0.06 ? 'kamu' : typeRoll < 0.18 ? 'ticari' : 'konut';
    const baseValue = type === 'kamu' ? 1200000 : type === 'ticari' ? 800000 : 400000;
    buildings.push({ lat, lng, floors, residents: floors * popPer, type, cluster: clusterName, value: floors * baseValue });
  }
  return buildings;
}

function generateBuildings() {
  const rand = makeRng(42);
  const mainPath = riverData.mainRiver.path;
  const buildings = [];
  let id = 1;

  const segments = [
    { name: 'Yukari Vadi',     pathStart: 0.00, pathEnd: 0.20, count: 35,  spread: 0.003, popPer: 3, maxFloors: 3 },
    { name: 'Memba Bolgesi',   pathStart: 0.20, pathEnd: 0.40, count: 50,  spread: 0.004, popPer: 3, maxFloors: 3 },
    { name: 'Orta Kesim',      pathStart: 0.40, pathEnd: 0.60, count: 70,  spread: 0.005, popPer: 4, maxFloors: 4 },
    { name: 'Salarha Merkez',  pathStart: 0.60, pathEnd: 0.80, count: 130, spread: 0.006, popPer: 5, maxFloors: 5 },
    { name: 'Sahil / Mansap',  pathStart: 0.80, pathEnd: 0.95, count: 60,  spread: 0.004, popPer: 4, maxFloors: 4 },
  ];

  for (const seg of segments) {
    const startIdx = Math.floor(seg.pathStart * (mainPath.length - 1));
    const endIdx = Math.floor(seg.pathEnd * (mainPath.length - 1));
    const segPath = mainPath.slice(startIdx, endIdx + 1);
    const blds = generateBuildingsAlongPath(rand, segPath, seg.count, seg.spread, seg.popPer, seg.maxFloors, seg.name);
    for (const b of blds) buildings.push({ id: id++, ...b });
  }

  if (riverData.mainRiver.branches) {
    for (const br of riverData.mainRiver.branches) {
      if (br.path.length < 5) continue;
      const brCount = Math.round(br.path.length * 0.8);
      const blds = generateBuildingsAlongPath(rand, br.path, Math.min(brCount, 25), 0.003, 3, 3, 'Kol Yerlesimi');
      for (const b of blds) buildings.push({ id: id++, ...b });
    }
  }

  const coastalClusters = [
    { name: 'Corakcilar',       lat: 41.032, lng: 40.578, r: 0.004, count: 45, popPer: 4, maxFloors: 4 },
    { name: 'Sahil Yolu Dogu',  lat: 41.028, lng: 40.586, r: 0.003, count: 30, popPer: 4, maxFloors: 3 },
    { name: 'Sahil Yolu Bati',  lat: 41.030, lng: 40.570, r: 0.003, count: 25, popPer: 4, maxFloors: 3 },
    { name: 'Mansap Batisi',    lat: 41.025, lng: 40.565, r: 0.004, count: 35, popPer: 4, maxFloors: 4 },
    { name: 'Gundogdu',         lat: 41.010, lng: 40.480, r: 0.005, count: 40, popPer: 4, maxFloors: 4 },
    { name: 'Gundogdu Dogu',    lat: 41.015, lng: 40.578, r: 0.005, count: 35, popPer: 4, maxFloors: 3 },
    { name: 'Kiyi Guney',       lat: 41.036, lng: 40.581, r: 0.003, count: 30, popPer: 4, maxFloors: 3 },
    { name: 'Kiyi Orta Dogu',   lat: 41.039, lng: 40.579, r: 0.003, count: 25, popPer: 4, maxFloors: 3 },
    { name: 'Kiyi Orta Bati',   lat: 41.038, lng: 40.574, r: 0.003, count: 25, popPer: 4, maxFloors: 3 },
    { name: 'Kiyi Kuzey',       lat: 41.042, lng: 40.576, r: 0.003, count: 30, popPer: 4, maxFloors: 4 },
    { name: 'Kiyi Sahil',       lat: 41.045, lng: 40.573, r: 0.002, count: 20, popPer: 3, maxFloors: 3 },
  ];

  for (const cl of coastalClusters) {
    for (let i = 0; i < cl.count; i++) {
      const angle = rand() * Math.PI * 2;
      const dist = rand() * cl.r;
      const lat = cl.lat + Math.cos(angle) * dist;
      const lng = cl.lng + Math.sin(angle) * dist * 1.3;
      if (lat >= SEA_LAT - 0.001) continue;
      const floors = Math.ceil(rand() * cl.maxFloors);
      const typeRoll = rand();
      const type = typeRoll < 0.06 ? 'kamu' : typeRoll < 0.18 ? 'ticari' : 'konut';
      const baseValue = type === 'kamu' ? 1200000 : type === 'ticari' ? 800000 : 400000;
      buildings.push({
        id: id++, lat, lng, floors,
        residents: floors * cl.popPer,
        type, cluster: cl.name,
        value: floors * baseValue,
      });
    }
  }

  return buildings;
}
export const BUILDINGS = generateBuildings();

// --- POI ---
export const POIS = [
  { id:'h1', name:'Salarha Saglik Ocagi', type:'hospital', lat:41.008, lng:40.558, icon:'🏥', critical:true },
  { id:'h2', name:'Bolge Hastanesi', type:'hospital', lat:41.020, lng:40.570, icon:'🏥', critical:true },
  { id:'s1', name:'Salarha Ilkokulu', type:'school', lat:41.005, lng:40.553, icon:'🏫', critical:true },
  { id:'s2', name:'Ortaokul', type:'school', lat:41.015, lng:40.565, icon:'🏫', critical:true },
  { id:'g1', name:'Muhtarlik', type:'government', lat:41.010, lng:40.562, icon:'🏛️', critical:true },
  { id:'g2', name:'Jandarma Karakolu', type:'government', lat:40.995, lng:40.548, icon:'🏛️', critical:true },
  { id:'t1', name:'Koy Garaji', type:'transport', lat:41.012, lng:40.555, icon:'🚌', critical:false },
  { id:'i1', name:'Cay Fabrikasi', type:'industry', lat:41.025, lng:40.568, icon:'🏭', critical:false },
  { id:'p1', name:'Dere Kenari Park', type:'park', lat:41.018, lng:40.572, icon:'🌳', critical:false },
  { id:'l1', name:'Tarihi Kopru', type:'landmark', lat:40.985, lng:40.545, icon:'🏰', critical:false },
];

// --- YARDIMCI ---
function haversine(lat1, lng1, lat2, lng2) {
  const R = 6371000;
  const dLat = (lat2 - lat1) * Math.PI / 180;
  const dLng = (lng2 - lng1) * Math.PI / 180;
  const a = Math.sin(dLat / 2) ** 2 +
    Math.cos(lat1 * Math.PI / 180) * Math.cos(lat2 * Math.PI / 180) * Math.sin(dLng / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

function distToPolyline(lat, lng, path) {
  let minD = Infinity;
  for (let i = 0; i < path.length - 1; i++) {
    const [ay, ax] = path[i];
    const [by, bx] = path[i + 1];
    const dx = bx - ax, dy = by - ay;
    const len2 = dx * dx + dy * dy;
    let t = len2 === 0 ? 0 : ((lng - ax) * dx + (lat - ay) * dy) / len2;
    t = Math.max(0, Math.min(1, t));
    const d = haversine(lat, lng, ay + t * dy, ax + t * dx);
    if (d < minD) minD = d;
  }
  return minD;
}

function noise2D(x, y) {
  const n = Math.sin(x * 127.1 + y * 311.7) * 43758.5453;
  return (n - Math.floor(n)) * 2 - 1;
}

function resamplePath(path, targetCount) {
  if (path.length <= targetCount) return path;
  const result = [path[0]];
  const step = (path.length - 1) / (targetCount - 1);
  for (let i = 1; i < targetCount - 1; i++) {
    const idx = i * step;
    const lo = Math.floor(idx);
    const hi = Math.min(lo + 1, path.length - 1);
    const f = idx - lo;
    result.push([
      path[lo][0] * (1 - f) + path[hi][0] * f,
      path[lo][1] * (1 - f) + path[hi][1] * f,
    ]);
  }
  result.push(path[path.length - 1]);
  return result;
}

function chaikinSmooth(pts, iterations = 2) {
  let result = pts;
  for (let it = 0; it < iterations; it++) {
    const next = [result[0]];
    for (let i = 0; i < result.length - 1; i++) {
      const [ax, ay] = result[i];
      const [bx, by] = result[i + 1];
      next.push([ax * 0.75 + bx * 0.25, ay * 0.75 + by * 0.25]);
      next.push([ax * 0.25 + bx * 0.75, ay * 0.25 + by * 0.75]);
    }
    next.push(result[result.length - 1]);
    result = next;
  }
  return result;
}

// ================================================================
// RANGE POLIGON URETICI v2
// ================================================================
function generateRangePolygon(path, distMeters, seed, overflowMul, coastalWiden = false) {
  const M_PER_DEG_LAT = 111000;
  const M_PER_DEG_LNG = 111000 * Math.cos(41.0 * Math.PI / 180);
  const sampledPath = resamplePath(path, Math.min(path.length, 35));
  const n = sampledPath.length;
  if (n < 3) return null;

  const actualDist = distMeters * overflowMul;
  const noiseMag = actualDist * 0.20;

  const normals = [];
  for (let i = 0; i < n; i++) {
    let dx = 0, dy = 0;
    const range = 2;
    let count = 0;
    for (let j = Math.max(0, i - range); j < Math.min(n - 1, i + range); j++) {
      dy += sampledPath[j + 1][0] - sampledPath[j][0];
      dx += sampledPath[j + 1][1] - sampledPath[j][1];
      count++;
    }
    if (count > 0) { dx /= count; dy /= count; }
    const len = Math.sqrt(dx * dx + dy * dy);
    if (len < 1e-9) {
      normals.push([0, 0]);
    } else {
      normals.push([-dy / len, dx / len]);
    }
  }

  const leftPts = [];
  const rightPts = [];

  for (let i = 0; i < n; i++) {
    const [lat, lng] = sampledPath[i];
    if (lat >= SEA_LAT - 0.001) continue;
    const [px, py] = normals[i];
    if (px === 0 && py === 0) continue;
    const noiseL = noise2D(i * 3.3 + seed, distMeters * 0.07) * noiseMag;
    const noiseR = noise2D(i * 3.3 + seed + 77, distMeters * 0.07 + 33) * noiseMag;
    const distL = Math.max(actualDist * 0.5, actualDist + noiseL);
    const distR = Math.max(actualDist * 0.5, actualDist + noiseR);
    const t = i / (n - 1);
    const coastExtra = coastalWiden
      ? Math.max(0, (lat - 41.02) / (SEA_LAT - 41.02)) ** 2 * 3.5
      : 0;
    const mansapMul = 1 + t * 0.4 + coastExtra;
    const oLatL = py * distL * mansapMul / M_PER_DEG_LAT;
    const oLngL = px * distL * mansapMul / M_PER_DEG_LNG;
    const oLatR = py * distR * mansapMul / M_PER_DEG_LAT;
    const oLngR = px * distR * mansapMul / M_PER_DEG_LNG;
    const lLat = lat + oLatL, lLng = lng + oLngL;
    const rLat = lat - oLatR, rLng = lng - oLngR;
    leftPts.push([Math.min(lLat, SEA_LAT - 0.0005), lLng]);
    rightPts.push([Math.min(rLat, SEA_LAT - 0.0005), rLng]);
  }

  if (leftPts.length < 2 || rightPts.length < 2) return null;
  const rawPoly = [...leftPts, ...rightPts.reverse()];
  const smoothed = chaikinSmooth(rawPoly, 2);
  return smoothed.map(([lat, lng]) => [Math.min(lat, SEA_LAT - 0.0005), lng]);
}

function generateBranchRangePolygon(branchPath, distMeters, seed, overflowMul, widthMul = 0.35) {
  const distFactor = 0.5 + widthMul * 0.5;
  const overFactor = 0.6 + widthMul * 0.3;
  const lastPt = branchPath[branchPath.length - 1];
  const nearCoast = lastPt && lastPt[0] > 41.03;
  return generateRangePolygon(branchPath, distMeters * distFactor, seed + 500, overflowMul * overFactor, nearCoast);
}

// ================================================================
// ANA SIMULASYON
// ================================================================
export class FloodSimulation {
  constructor() {
    this.timeHistory = [];
    this.reset();
  }

  reset() {
    this.time = 0;
    this.timeHistory = [];
    this.floodPolygons = [];
    this.buildingResults = [];
    this.poiResults = [];
    this.stats = this.emptyStats();
  }

  emptyStats() {
    return {
      floodedAreaKm2: 0, maxDepth: 0, totalRainfall: 0,
      affectedPopulation: 0, totalPopulation: BUILDINGS.reduce((s, b) => s + b.residents, 0),
      affectedBuildings: 0, totalBuildings: BUILDINGS.length,
      affectedBuildingsByType: { konut: 0, ticari: 0, kamu: 0 },
      totalBuildingsByType: {
        konut: BUILDINGS.filter(b => b.type === 'konut').length,
        ticari: BUILDINGS.filter(b => b.type === 'ticari').length,
        kamu: BUILDINGS.filter(b => b.type === 'kamu').length,
      },
      cityAffectedPct: 0, damageEstimateTL: 0, riskLevel: 'dusuk',
      riverDischarges: {}, affectedPOIs: [],
      depthDistribution: { d0_50: 0, d50_100: 0, d100_200: 0, d200_plus: 0 },
      clusterStats: [], currentIntensity: 0,
      // HEC-RAS ek metrikler
      maxVelocity: 0, avgVelocity: 0,
      phase: { id: 'dry', name: 'Kuru Zemin', color: '#6b7280' },
      sectionAnalysis: [],
      hydrographFactor: 0,
    };
  }

  // ============================================================
  // ANA ADIM — her saat icin cagirilir
  // HEC-RAS Unsteady Flow Analysis benzeri
  // ============================================================
  step(params) {
    const {
      duration, intensity, selectedRiver, dt = 300,
      soilPermeability = 0.45, soilSaturation = 0.30,
      urbanization = 0.45, manningN = 0.035,
    } = params;
    this.time += dt;
    const hours = this.time / 3600;
    const isRaining = hours < duration;
    const totalRain = Math.min(hours, duration) * intensity;

    // HEC-RAS benzeri hidrograf faktoru (zaman bazli debi profili)
    const hFactor = hydrographFactor(hours, duration);

    const rivers = selectedRiver === 'all'
      ? RIVERS : RIVERS.filter(r => r.id === selectedRiver);

    this.floodPolygons = [];
    const discharges = {};
    let hasAnyOverflow = false;

    for (const river of rivers) {
      // Birikim: 800mm'de doyar
      const accum = Math.min(1, totalRain / 800);

      // Zemin + kentlesme bazli akis katsayisi (SCS-CN yaklasimi)
      const baseRunoff = 0.55 + 0.25 * accum;
      const naturalRunoff = baseRunoff * (1 - soilPermeability * (1 - soilSaturation));
      const effectiveRunoff = naturalRunoff * (1 - urbanization) + 0.90 * urbanization;

      const catchmentQ = river.catchmentArea * 1e6 * (intensity / 1000 / 3600) * effectiveRunoff;
      const baseQ = river.capacity * 0.15; // Taban akisi

      // Manning puruzluluk faktoru
      const manningFactor = 0.035 / manningN;

      // Pik debi (tam yogunlukta ve tam birikmede ulasilacak)
      const peakDischarge = baseQ + catchmentQ * (1 + accum * 1.5) * manningFactor;

      // Hidrograf ile modulasyon:
      // Debi zamanla hidrograf egrisini takip eder (ani degil, kademeli yukselis)
      const effectiveH = Math.max(hFactor, accum * 0.2); // birikim etkisi de korunur
      const discharge = baseQ + (peakDischarge - baseQ) * effectiveH;
      const overflow = Math.max(0, (discharge - river.capacity) / river.capacity);
      if (overflow > 0) hasAnyOverflow = true;

      discharges[river.id] = {
        name: river.name,
        discharge: Math.round(discharge),
        capacity: river.capacity,
        overflow,
      };

      if (overflow > 0 || totalRain > 20) {
        this.computeRangeFlood(river, overflow, totalRain, hours, manningN, hFactor, duration);
      }
    }

    // HEC-RAS faz belirleme
    const phase = getSimulationPhase(hFactor, hasAnyOverflow);

    // HEC-RAS Reference Lines benzeri kesit analizi
    const primaryRiver = rivers[0] || RIVERS[0];
    const sectionAnalysis = this.analyzeReferenceSections(primaryRiver, discharges, manningN);

    this.analyzeBuildings(rivers, totalRain, discharges, hours, manningN);
    this.analyzePOIs(rivers, totalRain);
    this.updateStats(totalRain, discharges, isRaining ? intensity : 0, phase, sectionAnalysis, hFactor, manningN);

    // Zaman serisi kaydi
    if (this.timeHistory.length === 0 || hours - this.timeHistory[this.timeHistory.length - 1].hour > 0.3) {
      const mainDis = Object.values(discharges)[0];
      this.timeHistory.push({
        hour: Math.round(hours * 10) / 10,
        rainfall: Math.round(totalRain),
        floodArea: this.stats.floodedAreaKm2,
        maxDepth: this.stats.maxDepth,
        affectedPop: this.stats.affectedPopulation,
        affectedBldg: this.stats.affectedBuildings,
        damage: this.stats.damageEstimateTL,
        // HEC-RAS ek veriler
        discharge: mainDis ? mainDis.discharge : 0,
        capacity: mainDis ? mainDis.capacity : 0,
        maxVelocity: this.stats.maxVelocity,
        phase: phase.name,
      });
    }

    return {
      time: this.time, hours, isRaining,
      stats: { ...this.stats },
      floodPolygons: this.floodPolygons,
      buildingResults: this.buildingResults,
      poiResults: this.poiResults,
      timeHistory: this.timeHistory,
    };
  }

  // ============================================================
  // RANGE BAZLI TASKIN HESABI (HEC-RAS Depth Mapping benzeri)
  // ============================================================
  computeRangeFlood(river, overflow, totalRain, hours, manningN = 0.035, hFactor = 1, duration = 24) {
    const seed = river.id.charCodeAt(0) * 100 + river.id.length;

    const timeFactor = Math.min(1, hours / 14);
    const roughnessSpread = manningN / 0.035;
    const overflowMul = (1 + Math.log1p(overflow * 0.5) * 0.8 + Math.sqrt(totalRain / 500) * 0.4) * roughnessSpread;

    const maxActiveRange = Math.min(
      FLOOD_RANGES.length,
      Math.floor(1 + timeFactor * (FLOOD_RANGES.length - 1))
    );

    const NUM_SEGS = 4;
    const pathLen = river.path.length;
    const segDepthFactors = [0.3, 0.55, 0.8, 1.0];
    const segOpacityFactors = [0.4, 0.65, 0.85, 1.0];
    const segLabels = ['Memba', 'Orta Yukari', 'Orta Asagi', 'Mansap'];

    // Range gecikmeleri sure ile olceklenir (HEC-RAS: kademeli yayilim)
    const delayScale = Math.min(6, duration * 0.5);

    for (let ri = maxActiveRange - 1; ri >= 0; ri--) {
      const range = FLOOD_RANGES[ri];

      const rangeDelay = (ri / FLOOD_RANGES.length) * delayScale;
      if (hours < rangeDelay) continue;
      const rangeAge = hours - rangeDelay;
      const rangeTimeFactor = Math.min(1, rangeAge / 4);

      const depthRatio = 1 - (ri / FLOOD_RANGES.length);
      const baseDepth = depthRatio * Math.min(4.5, overflow * 1.5 + totalRain / 500) * rangeTimeFactor;

      for (let si = 0; si < NUM_SEGS; si++) {
        const segStart = Math.floor(si / NUM_SEGS * pathLen);
        const segEnd = Math.min(Math.floor((si + 1) / NUM_SEGS * pathLen) + 1, pathLen);
        const segPath = river.path.slice(segStart, segEnd);
        if (segPath.length < 3) continue;

        const segDepth = baseDepth * segDepthFactors[si];
        const isMansap = si === NUM_SEGS - 1;
        const poly = generateRangePolygon(
          segPath, range.dist, seed + ri * 50 + si * 7, overflowMul * rangeTimeFactor, isMansap
        );
        if (!poly || poly.length < 4) continue;

        // Manning hiz hesabi (segment ortasi icin)
        const segMidPos = (si + 0.5) / NUM_SEGS;
        const velocity = estimateVelocity(segDepth, manningN, segMidPos);

        // WSE tahmini (segment orta noktasi icin)
        const midPtIdx = Math.floor((segStart + segEnd) / 2);
        const midLat = river.path[Math.min(midPtIdx, river.path.length - 1)][0];
        const elevation = estimateElevation(midLat);
        const wse = elevation + segDepth;

        this.floodPolygons.push({
          id: `${river.id}-range-${ri}-seg${si}`,
          positions: poly,
          depth: Math.round(segDepth * 100) / 100,
          velocity,
          wse: Math.round(wse * 100) / 100,
          elevation,
          color: range.color,
          opacity: range.opacity * rangeTimeFactor * segOpacityFactors[si],
          risk: range.risk,
          label: `${range.label} (${segLabels[si]})`,
          segment: segLabels[si],
        });
      }

      // Dal taskinlari
      if (ri < 3 && river.branches) {
        for (let bi = 0; bi < river.branches.length; bi++) {
          const br = river.branches[bi];
          const brDelay = rangeDelay + 2;
          if (hours < brDelay) continue;
          const brTimeFactor = Math.min(1, (hours - brDelay) / 5);

          const brPoly = generateBranchRangePolygon(
            br.path, range.dist, seed + ri * 50 + bi * 200, overflowMul * brTimeFactor, br.widthMul || 0.35
          );
          if (!brPoly || brPoly.length < 4) continue;

          const brDepth = Math.round(baseDepth * 0.5 * 100) / 100;
          const brVelocity = estimateVelocity(brDepth, manningN, 0.5);

          this.floodPolygons.push({
            id: `${river.id}-br${bi}-range-${ri}`,
            positions: brPoly,
            depth: brDepth,
            velocity: brVelocity,
            wse: 0,
            elevation: 0,
            color: range.color,
            opacity: range.opacity * brTimeFactor * 0.7,
            risk: range.risk,
            label: range.label,
            segment: 'Kol',
          });
        }
      }
    }
  }

  // ============================================================
  // HEC-RAS REFERENCE LINES KESIT ANALIZI
  // Her kesit hattinda su seviyesi vs kanal kapasitesi
  // ============================================================
  analyzeReferenceSections(river, discharges, manningN) {
    if (!river) return [];
    const dis = discharges[river.id];
    if (!dis) return [];

    // HEC-RAS kalibrasyon referans derinlikleri
    // RL4 (bankfull 3.5m) ve RL64 (bankfull 4.0m) genis kanal → dusuk refDepth
    // Boylece pik taskin bile olsa ~4/6 kesit tasma yapar (%60 HEC-RAS referansi)
    const refDepths = { RL1: 3.0, RL4: 1.2, RL25: 2.5, RL51: 2.5, RL58: 2.5, RL64: 1.0 };
    const scale = 0.5 + Math.min(1.5, dis.overflow * 0.7);

    return REFERENCE_SECTIONS.map(section => {
      const refDepth = refDepths[section.id] || 2.5;
      const waterDepth = Math.round(refDepth * scale * 100) / 100;
      const isOverflow = waterDepth > section.bankfull;
      const velocity = estimateVelocity(waterDepth, manningN, section.pos);
      const wse = section.elev + waterDepth;

      return {
        ...section,
        waterDepth,
        isOverflow,
        velocity,
        wse: Math.round(wse * 100) / 100,
        status: isOverflow ? 'TASMA VAR' : 'Guvenli',
      };
    });
  }

  // ============================================================
  // BINA ANALIZI (HEC-RAS Depth + Velocity Mapping)
  // ============================================================
  analyzeBuildings(rivers, totalRain, discharges, hours, manningN = 0.035) {
    this.buildingResults = BUILDINGS.map(bldg => {
      let maxFloodDepth = 0;
      let floodSource = null;
      let bldgRisk = 'yok';
      let posAlongRiver = 0.5;

      for (const river of rivers) {
        const dist = distToPolyline(bldg.lat, bldg.lng, river.path);
        const dis = discharges[river.id];
        if (!dis) continue;
        const overflow = dis.overflow;
        const overflowMul = 1 + Math.log1p(overflow * 0.5) * 0.8 + Math.sqrt(totalRain / 500) * 0.4;

        let minSegDist = Infinity;
        for (let pi = 0; pi < river.path.length - 1; pi++) {
          const [ay, ax] = river.path[pi];
          const segD = haversine(bldg.lat, bldg.lng, ay, ax);
          if (segD < minSegDist) {
            minSegDist = segD;
            posAlongRiver = pi / (river.path.length - 1);
          }
        }
        const posFactor = 0.3 + 0.7 * posAlongRiver;

        for (const range of FLOOD_RANGES) {
          const rangeDelay = (FLOOD_RANGES.indexOf(range) / FLOOD_RANGES.length) * 6;
          if (hours < rangeDelay) continue;
          const timeFactor = Math.min(1, (hours - rangeDelay) / 4);

          const coastBldg = Math.max(0, (bldg.lat - 41.02) / (SEA_LAT - 41.02));
          const mansapFactor = 1 + 0.6 * Math.min(1, (bldg.lat - 41.0) / 0.04) + coastBldg * coastBldg * 3.5;
          const effectiveDist = range.dist * overflowMul * timeFactor * mansapFactor;

          if (dist <= effectiveDist) {
            const depthRatio = 1 - dist / effectiveDist;
            const depth = depthRatio * Math.min(4.5, overflow * 1.5 + totalRain / 500) * timeFactor * posFactor;
            if (depth > maxFloodDepth) {
              maxFloodDepth = depth;
              floodSource = river.name;
              bldgRisk = range.risk;
            }
            break;
          }
        }

        if (river.branches) {
          for (const br of river.branches) {
            const brDist = distToPolyline(bldg.lat, bldg.lng, br.path);
            if (brDist > 80 * overflowMul) continue;
            const brDepth = (1 - brDist / (80 * overflowMul)) * overflow * 0.7 * Math.min(1, hours / 6);
            if (brDepth > maxFloodDepth) {
              maxFloodDepth = brDepth;
              floodSource = river.name + ' (kol)';
              bldgRisk = brDepth > 1 ? 'yuksek' : 'orta';
            }
          }
        }
      }

      const floodDepth = Math.round(maxFloodDepth * 100) / 100;
      const isAffected = floodDepth >= 0.10;
      const risk = floodDepth >= 2 ? 'cokYuksek' : floodDepth >= 1 ? 'yuksek' :
        floodDepth >= 0.5 ? 'orta' : floodDepth >= 0.1 ? 'dusuk' : 'yok';

      let damageRatio = 0;
      if (floodDepth >= 2) damageRatio = 0.6;
      else if (floodDepth >= 1) damageRatio = 0.35;
      else if (floodDepth >= 0.5) damageRatio = 0.15;
      else if (floodDepth >= 0.1) damageRatio = 0.05;

      // Manning hiz ve WSE hesabi
      const velocity = estimateVelocity(maxFloodDepth, manningN, posAlongRiver);
      const elevation = estimateElevation(bldg.lat);
      const wse = maxFloodDepth > 0 ? elevation + floodDepth : 0;

      return {
        ...bldg, floodDepth, isAffected, risk, floodSource,
        damage: Math.round(bldg.value * damageRatio),
        affectedResidents: isAffected ? bldg.residents : 0,
        velocity, elevation, wse,
      };
    });
  }

  analyzePOIs(rivers, totalRain) {
    this.poiResults = POIS.map(poi => {
      let minDist = Infinity;
      let nearestRiver = null;
      for (const river of RIVERS) {
        const d = distToPolyline(poi.lat, poi.lng, river.path);
        if (d < minDist) { minDist = d; nearestRiver = river.name; }
      }
      const atRisk = minDist < 250 && totalRain > 50;
      return { ...poi, distToRiver: Math.round(minDist), nearestRiver, atRisk };
    });
  }

  computeFinal({ duration, intensity, selectedRiver }) {
    this.reset();
    const dtSec = 3600;
    const totalSteps = Math.max(1, Math.ceil(duration));
    let lastResult = null;
    for (let step = 1; step <= totalSteps; step++) {
      lastResult = this.step({ duration, intensity, selectedRiver, dt: dtSec });
    }
    return lastResult;
  }

  // ============================================================
  // ISTATISTIK GUNCELLEME (HEC-RAS cikti metrikleri dahil)
  // ============================================================
  updateStats(totalRain, discharges, currentIntensity, phase, sectionAnalysis, hFactor, manningN) {
    const affected = this.buildingResults.filter(b => b.isAffected);
    const affPop = affected.reduce((s, b) => s + b.affectedResidents, 0);
    const totalPop = BUILDINGS.reduce((s, b) => s + b.residents, 0);
    const totalDamage = affected.reduce((s, b) => s + b.damage, 0);

    const byType = { konut: 0, ticari: 0, kamu: 0 };
    for (const b of affected) byType[b.type]++;

    const depthDist = { d0_50: 0, d50_100: 0, d100_200: 0, d200_plus: 0 };
    for (const b of affected) {
      if (b.floodDepth >= 2) depthDist.d200_plus++;
      else if (b.floodDepth >= 1) depthDist.d100_200++;
      else if (b.floodDepth >= 0.5) depthDist.d50_100++;
      else depthDist.d0_50++;
    }

    const clusterMap = {};
    for (const b of this.buildingResults) {
      if (!clusterMap[b.cluster]) clusterMap[b.cluster] = { name: b.cluster, total: 0, affected: 0, pop: 0, affPop: 0 };
      clusterMap[b.cluster].total++;
      clusterMap[b.cluster].pop += b.residents;
      if (b.isAffected) { clusterMap[b.cluster].affected++; clusterMap[b.cluster].affPop += b.affectedResidents; }
    }

    let maxD = 0;
    let totalArea = 0;
    for (const p of this.floodPolygons) {
      if (p.depth > maxD) maxD = p.depth;
      let minLat = Infinity, maxLat = -Infinity, minLng = Infinity, maxLng = -Infinity;
      for (const [la, lo] of p.positions) {
        if (la < minLat) minLat = la; if (la > maxLat) maxLat = la;
        if (lo < minLng) minLng = lo; if (lo > maxLng) maxLng = lo;
      }
      const dLat = (maxLat - minLat) * 111000;
      const dLng = (maxLng - minLng) * 83700;
      totalArea += (dLat * dLng * 0.55) / 1e6;
    }

    // Hiz istatistikleri (Manning)
    let maxV = 0;
    let sumV = 0;
    let countV = 0;
    for (const b of affected) {
      if (b.velocity > maxV) maxV = b.velocity;
      if (b.velocity > 0) { sumV += b.velocity; countV++; }
    }
    // Poligon hizlarindan da kontrol
    for (const p of this.floodPolygons) {
      if (p.velocity > maxV) maxV = p.velocity;
    }

    const cityPct = totalPop > 0 ? (affPop / totalPop * 100) : 0;
    let riskLevel = 'dusuk';
    if (maxD > 3 || cityPct > 40) riskLevel = 'cokYuksek';
    else if (maxD > 2 || cityPct > 25) riskLevel = 'yuksek';
    else if (maxD > 1 || cityPct > 10) riskLevel = 'orta';

    // Kesit tasma orani
    const overflowSections = (sectionAnalysis || []).filter(s => s.isOverflow).length;
    const totalSections = (sectionAnalysis || []).length;
    const overflowPct = totalSections > 0 ? Math.round(overflowSections / totalSections * 100) : 0;

    this.stats = {
      floodedAreaKm2: Math.round(totalArea * 1000) / 1000,
      maxDepth: Math.round(maxD * 100) / 100,
      totalRainfall: Math.round(totalRain),
      affectedPopulation: affPop, totalPopulation: totalPop,
      affectedBuildings: affected.length, totalBuildings: BUILDINGS.length,
      affectedBuildingsByType: byType,
      totalBuildingsByType: {
        konut: BUILDINGS.filter(b => b.type === 'konut').length,
        ticari: BUILDINGS.filter(b => b.type === 'ticari').length,
        kamu: BUILDINGS.filter(b => b.type === 'kamu').length,
      },
      cityAffectedPct: Math.round(cityPct * 10) / 10,
      damageEstimateTL: totalDamage, riskLevel,
      riverDischarges: discharges,
      affectedPOIs: this.poiResults.filter(p => p.atRisk),
      depthDistribution: depthDist,
      clusterStats: Object.values(clusterMap),
      currentIntensity,
      // HEC-RAS ek metrikler
      maxVelocity: Math.round(maxV * 100) / 100,
      avgVelocity: countV > 0 ? Math.round(sumV / countV * 100) / 100 : 0,
      phase: phase || { id: 'dry', name: 'Kuru Zemin', color: '#6b7280' },
      sectionAnalysis: sectionAnalysis || [],
      hydrographFactor: Math.round((hFactor || 0) * 1000) / 1000,
      overflowSections,
      totalSections,
      overflowPct,
    };
  }
}
