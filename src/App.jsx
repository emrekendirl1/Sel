import { useState, useCallback, useRef, useEffect } from 'react';
import FloodMap from './FloodMap';
import ControlPanel, { INTENSITY_LEVELS } from './ControlPanel';
import Charts from './Charts';
import { FloodSimulation } from './simulation';

const emptyStats = {
  floodedAreaKm2: 0, maxDepth: 0, totalRainfall: 0,
  affectedPopulation: 0, totalPopulation: 0,
  affectedBuildings: 0, totalBuildings: 0,
  affectedBuildingsByType: { konut: 0, ticari: 0, kamu: 0 },
  totalBuildingsByType: { konut: 0, ticari: 0, kamu: 0 },
  cityAffectedPct: 0, damageEstimateTL: 0, riskLevel: 'dusuk',
  riverDischarges: {}, affectedPOIs: [],
  depthDistribution: { d0_50: 0, d50_100: 0, d100_200: 0, d200_plus: 0 },
  clusterStats: [], currentIntensity: 0,
  // HEC-RAS ek metrikler
  maxVelocity: 0, avgVelocity: 0,
  phase: { id: 'dry', name: 'Kuru Zemin', color: '#6b7280' },
  sectionAnalysis: [], hydrographFactor: 0,
  overflowSections: 0, totalSections: 0, overflowPct: 0,
};

const RISK_LABELS = {
  cokYuksek: 'COK YUKSEK', yuksek: 'YUKSEK',
  orta: 'ORTA', dusuk: 'DUSUK', minimal: 'MINIMAL',
};
const RISK_BADGE_STYLES = {
  cokYuksek: { bg: '#7f1d1d', color: '#fca5a5' },
  yuksek:    { bg: '#7c2d12', color: '#fdba74' },
  orta:      { bg: '#713f12', color: '#fde047' },
  dusuk:     { bg: '#1e3a5f', color: '#93c5fd' },
  minimal:   { bg: '#1a2029', color: '#90e0ef' },
};
const LEGEND_ITEMS = [
  { label: 'Cok Yuksek', color: '#b71c1c' },
  { label: 'Yuksek', color: '#e65100' },
  { label: 'Orta', color: '#f9a825' },
  { label: 'Dusuk', color: '#1976d2' },
  { label: 'Minimal', color: '#81d4fa' },
];

export default function App() {
  const [duration, setDuration] = useState(24);
  const [intensityIdx, setIntensityIdx] = useState(2);
  const [selectedRiver, setSelectedRiver] = useState('taslidere-salarha');
  const [tileLayer, setTileLayer] = useState('satellite');
  const [layers, setLayers] = useState({
    showBuildings: true, showPOIs: true, showRivers: true, showFlood: true,
  });

  // Yeni zemin & arazi parametreleri
  const [soilPermeability, setSoilPermeability] = useState(0.45);
  const [soilSaturation, setSoilSaturation] = useState(0.30);
  const [urbanization, setUrbanization] = useState(0.45);
  const [manningN, setManningN] = useState(0.035);

  const [stats, setStats] = useState(emptyStats);
  const [simResult, setSimResult] = useState(null);
  const [timeHistory, setTimeHistory] = useState([]);
  const [computed, setComputed] = useState(false);
  const [animating, setAnimating] = useState(false);
  const [currentHour, setCurrentHour] = useState(0);

  const animRef = useRef(null);
  const intensity = INTENSITY_LEVELS[intensityIdx].mm;

  useEffect(() => {
    return () => {
      if (animRef.current?.intervalId) clearInterval(animRef.current.intervalId);
    };
  }, []);

  const compute = useCallback(() => {
    if (animRef.current?.intervalId) clearInterval(animRef.current.intervalId);

    const sim = new FloodSimulation();
    const totalSteps = Math.ceil(duration);
    let step = 0;
    const interval = Math.max(50, Math.floor(3000 / totalSteps));

    setAnimating(true);
    setCurrentHour(0);

    const tick = () => {
      step++;
      const result = sim.step({
        duration, intensity, selectedRiver, dt: 3600,
        soilPermeability, soilSaturation, urbanization, manningN,
      });

      setStats(result.stats);
      setSimResult(result);
      setTimeHistory([...result.timeHistory]);
      setCurrentHour(step);

      if (step >= totalSteps) {
        clearInterval(animRef.current.intervalId);
        animRef.current = null;
        setComputed(true);
        setAnimating(false);
      }
    };

    tick();

    if (totalSteps > 1) {
      const intervalId = setInterval(tick, interval);
      animRef.current = { intervalId };
    } else {
      setComputed(true);
      setAnimating(false);
    }
  }, [duration, intensity, selectedRiver, soilPermeability, soilSaturation, urbanization, manningN]);

  const reset = useCallback(() => {
    if (animRef.current?.intervalId) {
      clearInterval(animRef.current.intervalId);
      animRef.current = null;
    }
    setStats(emptyStats);
    setSimResult(null);
    setTimeHistory([]);
    setComputed(false);
    setAnimating(false);
    setCurrentHour(0);
  }, []);

  const riskBadge = RISK_BADGE_STYLES[stats.riskLevel] || RISK_BADGE_STYLES.dusuk;

  return (
    <div style={{ display: 'flex', height: '100vh', overflow: 'hidden' }}>
      <ControlPanel
        duration={duration} setDuration={setDuration}
        intensityIdx={intensityIdx} setIntensityIdx={setIntensityIdx}
        selectedRiver={selectedRiver} setSelectedRiver={setSelectedRiver}
        onCompute={compute} onReset={reset} computed={computed}
        animating={animating}
        stats={stats}
        tileLayer={tileLayer} setTileLayer={setTileLayer}
        layers={layers} setLayers={setLayers}
        soilPermeability={soilPermeability} setSoilPermeability={setSoilPermeability}
        soilSaturation={soilSaturation} setSoilSaturation={setSoilSaturation}
        urbanization={urbanization} setUrbanization={setUrbanization}
        manningN={manningN} setManningN={setManningN}
      />

      <div style={{ flex: 1, position: 'relative' }}>
        <FloodMap
          simResult={simResult}
          tileLayer={tileLayer}
          selectedRiver={selectedRiver}
          stats={stats}
          {...layers}
        />

        {/* Ust bilgi: animasyon ilerlemesi */}
        {animating && (
          <div style={{
            position: 'absolute', top: 12, left: '50%', transform: 'translateX(-50%)',
            zIndex: 1000, background: 'rgba(10,14,20,0.92)', border: '1px solid #2a3040',
            borderRadius: 8, padding: '8px 20px', display: 'flex', gap: 16,
            alignItems: 'center', fontSize: 12,
          }}>
            {/* Faz gostergesi */}
            <span style={{
              padding: '2px 8px', borderRadius: 4, fontSize: 10, fontWeight: 700,
              background: stats.phase?.color ? `${stats.phase.color}22` : '#1a2029',
              color: stats.phase?.color || '#8892a4',
              border: `1px solid ${stats.phase?.color || '#2a3040'}44`,
            }}>
              {stats.phase?.name || 'Kuru Zemin'}
            </span>
            <span style={{ color: '#60a5fa', fontWeight: 600 }}>
              {currentHour} / {duration} saat
            </span>
            <div style={{
              width: 120, height: 4, background: '#1a2029', borderRadius: 2, overflow: 'hidden',
            }}>
              <div style={{
                width: `${(currentHour / duration) * 100}%`, height: '100%',
                background: `linear-gradient(90deg, #3b82f6, ${stats.phase?.color || '#60a5fa'})`,
                borderRadius: 2, transition: 'width 0.1s',
              }} />
            </div>
            <span style={{ color: '#e2e8f0' }}>
              Bina: <strong style={{ color: '#ef4444' }}>{stats.affectedBuildings}</strong>
            </span>
            {stats.maxVelocity > 0 && (
              <span style={{ color: '#f97316' }}>
                V<sub>max</sub>: <strong>{stats.maxVelocity}</strong> m/s
              </span>
            )}
          </div>
        )}

        {/* Alt bilgi bari — yari saydam */}
        <div style={{
          position: 'absolute', bottom: 0, left: 0, right: 0, zIndex: 1000,
          background: 'rgba(10, 14, 20, 0.75)',
          backdropFilter: 'blur(16px)', WebkitBackdropFilter: 'blur(16px)',
          borderTop: '1px solid rgba(42, 48, 64, 0.5)',
          padding: '8px 20px',
          display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 16,
        }}>
          {/* Sol: Lejant */}
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            {LEGEND_ITEMS.map(item => (
              <div key={item.label} style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
                <div style={{
                  width: 10, height: 10, borderRadius: 2,
                  background: item.color, border: '1px solid rgba(255,255,255,0.12)',
                }} />
                <span style={{ fontSize: 9, color: '#8892a4', whiteSpace: 'nowrap' }}>{item.label}</span>
              </div>
            ))}
          </div>

          {/* Orta + Sag: Sonuclar (sadece hesaplama sonrasi) */}
          {computed && (
            <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
              <StatChip label="Yagis" value={`${stats.totalRainfall} mm`} color="#60a5fa" />
              <Divider />
              <StatChip label="Maks. Derinlik" value={`${stats.maxDepth} m`}
                color={stats.maxDepth >= 2 ? '#ef4444' : stats.maxDepth >= 1 ? '#f97316' : '#60a5fa'} />
              <Divider />
              <StatChip label="Maks. Hiz" value={`${stats.maxVelocity} m/s`}
                color={stats.maxVelocity >= 4 ? '#ef4444' : stats.maxVelocity >= 2 ? '#f97316' : '#60a5fa'} />
              <Divider />
              <StatChip label="Etk. Bina" value={stats.affectedBuildings} color="#ef4444" />
              <Divider />
              <StatChip label="Risk Nufus" value={stats.affectedPopulation.toLocaleString('tr-TR')} color="#f97316" />
              <Divider />
              <StatChip label="Tasma" value={`%${stats.overflowPct}`}
                color={stats.overflowPct >= 50 ? '#ef4444' : stats.overflowPct > 0 ? '#eab308' : '#22c55e'} />
              <Divider />
              <StatChip label="Tah. Hasar" value={`${(stats.damageEstimateTL / 1e6).toFixed(1)}M TL`} color="#f97316" />
              <div style={{
                padding: '3px 10px', borderRadius: 5, fontWeight: 700, fontSize: 10,
                background: riskBadge.bg, color: riskBadge.color,
                whiteSpace: 'nowrap',
              }}>
                {RISK_LABELS[stats.riskLevel] || 'DUSUK'}
              </div>
            </div>
          )}
        </div>
      </div>

      <Charts stats={stats} timeHistory={timeHistory} />
    </div>
  );
}

function StatChip({ label, value, color }) {
  return (
    <div style={{ textAlign: 'center' }}>
      <div style={{ fontSize: 13, fontWeight: 700, color, lineHeight: 1.2 }}>{value}</div>
      <div style={{ fontSize: 8, color: '#5a6478', letterSpacing: 0.3 }}>{label}</div>
    </div>
  );
}

function Divider() {
  return <div style={{ width: 1, height: 20, background: '#2a3040' }} />;
}
