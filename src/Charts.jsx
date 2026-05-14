import {
  BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip as RTooltip,
  ResponsiveContainer, PieChart, Pie, Cell, AreaChart, Area, Legend,
  LineChart, Line, ReferenceLine, ComposedChart,
} from 'recharts';

// Profesyonel renk paleti — HEC-RAS cikti tonlarina uyumlu
const P = {
  // Ana veri renkleri
  debi:     '#38bdf8',   // acik mavi — su/debi
  debiDark: '#0284c7',
  hiz:      '#fb923c',   // turuncu — hiz
  depth:    '#60a5fa',   // mavi — derinlik
  danger:   '#f87171',   // kirmizi — tehlike
  safe:     '#34d399',   // yesil — guvenli
  warning:  '#fbbf24',   // sari — uyari
  hasar:    '#c084fc',   // mor — hasar/maliyet
  nufus:    '#f472b6',   // pembe — nufus
  bina:     '#fb923c',   // turuncu — bina

  // Derinlik skala renkleri (mavi → amber gecis, kirmizi yok)
  d1:       '#7dd3fc',   // 0-50cm  acik gok mavisi
  d2:       '#38bdf8',   // 50-100cm orta mavi
  d3:       '#f59e0b',   // 100-200cm amber
  d4:       '#ea580c',   // 200cm+  koyu turuncu

  // Yapisal
  grid:     '#1e293b',
  gridSoft: '#1e293b44',
  axis:     '#334155',
  tick:     '#64748b',
  label:    '#94a3b8',
  bg:       '#0f172a',
  bgCard:   '#1e293b',
  border:   '#334155',
  text:     '#e2e8f0',
  textDim:  '#94a3b8',
};

const tooltipStyle = {
  background: '#0f172a',
  border: `1px solid ${P.border}`,
  borderRadius: 8,
  fontSize: 11,
  color: P.text,
  boxShadow: '0 4px 20px rgba(0,0,0,0.5)',
  padding: '8px 12px',
};

const legendStyle = {
  fontSize: 10,
  color: P.textDim,
  paddingTop: 4,
};

const axisTickStyle = { fill: P.tick, fontSize: 10 };
const axisLineStyle = { stroke: P.axis };
const gridStyle = { strokeDasharray: '3 6', stroke: P.gridSoft };

const sectionTitle = (label, accent) => (
  <div style={{
    fontSize: 10, fontWeight: 700, textTransform: 'uppercase',
    letterSpacing: 1.2, color: P.textDim, marginBottom: 10,
    paddingLeft: 10, borderLeft: `2px solid ${accent || P.debi}`,
    lineHeight: '14px',
  }}>
    {label}
  </div>
);

const cardStyle = {
  background: P.bgCard,
  borderRadius: 10,
  padding: '14px 12px',
  marginBottom: 10,
  border: `1px solid ${P.border}44`,
};

// --- Hidrograf (Debi - Zaman) ---
function HydrographChart({ timeHistory }) {
  const data = (timeHistory || []).filter((_, i) => i % 2 === 0);
  if (data.length < 2) return null;
  const maxCap = data.reduce((m, d) => Math.max(m, d.capacity || 0), 0);

  return (
    <div style={cardStyle}>
      {sectionTitle('Hidrograf (Debi - Zaman)', P.debi)}
      <ResponsiveContainer width="100%" height={190}>
        <ComposedChart data={data} margin={{ top: 5, right: 10, left: 0, bottom: 20 }}>
          <defs>
            <linearGradient id="gradDebi" x1="0" y1="0" x2="0" y2="1">
              <stop offset="5%" stopColor={P.debi} stopOpacity={0.35} />
              <stop offset="95%" stopColor={P.debi} stopOpacity={0.02} />
            </linearGradient>
          </defs>
          <CartesianGrid {...gridStyle} />
          <XAxis dataKey="hour" tick={axisTickStyle} axisLine={axisLineStyle}
            label={{ value: 'Saat', position: 'insideBottom', offset: -12, fill: P.textDim, fontSize: 9 }} />
          <YAxis tick={axisTickStyle} axisLine={axisLineStyle}
            label={{ value: 'm\u00b3/s', angle: -90, position: 'insideLeft', fill: P.textDim, fontSize: 9, offset: 10 }} />
          <RTooltip contentStyle={tooltipStyle} cursor={{ stroke: P.debi, strokeOpacity: 0.3 }}
            formatter={(v, name) => [
              name === 'Debi' ? `${v} m\u00b3/s` : `${v} m/s`, name
            ]} />
          <Legend wrapperStyle={legendStyle} />
          {maxCap > 0 && (
            <ReferenceLine y={maxCap} stroke={P.danger} strokeDasharray="6 4" strokeOpacity={0.6}
              label={{ value: 'Kapasite', fill: P.danger, fontSize: 9, position: 'right' }} />
          )}
          <Area type="monotone" dataKey="discharge" stroke={P.debi} fill="url(#gradDebi)"
            strokeWidth={2.5} name="Debi" />
          <Line type="monotone" dataKey="maxVelocity" stroke={P.hiz}
            strokeWidth={1.5} dot={false} name="Maks. Hiz" strokeDasharray="4 2" />
        </ComposedChart>
      </ResponsiveContainer>
    </div>
  );
}

// --- Kesit Profil Analizi ---
// Profesyonel HEC-RAS tonlari: amber (tasma), cyan (guvenli), koyu mavi-gri (kanal)
const SEC = {
  overflow: '#f59e0b',   // amber — tasma
  safe:     '#22d3ee',   // cyan — guvenli
  channel:  '#475569',   // koyu gri-mavi — kanal referans
  accent:   '#f59e0b',   // baslik vurgu
};

function SectionAnalysisChart({ stats }) {
  const sections = stats.sectionAnalysis || [];
  if (sections.length === 0) return null;
  const data = sections.map(s => ({
    name: s.id.replace('RL', ''),
    suDerinligi: s.waterDepth,
    kanalKapasitesi: s.bankfull,
    hiz: s.velocity,
    tasma: s.isOverflow,
  }));
  const overflowCount = sections.filter(s => s.isOverflow).length;

  return (
    <div style={cardStyle}>
      {sectionTitle(`Kesit Analizi (${overflowCount}/${sections.length} Tasma)`, SEC.accent)}
      <ResponsiveContainer width="100%" height={180}>
        <BarChart data={data} barGap={4} margin={{ top: 5, right: 10, left: 0, bottom: 5 }}>
          <CartesianGrid {...gridStyle} />
          <XAxis dataKey="name" tick={axisTickStyle} axisLine={axisLineStyle} />
          <YAxis tick={axisTickStyle} axisLine={axisLineStyle}
            label={{ value: 'm', angle: -90, position: 'insideLeft', fill: P.textDim, fontSize: 9, offset: 10 }} />
          <RTooltip contentStyle={tooltipStyle}
            formatter={(v, name) => {
              if (name === 'Su Seviyesi') return [`${v} m`, name];
              if (name === 'Bankfull') return [`${v} m`, 'Kanal Derinligi'];
              return [v, name];
            }} />
          <Legend wrapperStyle={legendStyle} />
          <Bar dataKey="kanalKapasitesi" fill={SEC.channel} name="Bankfull" radius={[4,4,0,0]}
            fillOpacity={0.75} />
          <Bar dataKey="suDerinligi" name="Su Seviyesi" radius={[4,4,0,0]}>
            {data.map((entry, i) => (
              <Cell key={i}
                fill={entry.tasma ? SEC.overflow : SEC.safe}
                fillOpacity={entry.tasma ? 0.9 : 0.75} />
            ))}
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

// --- Bina Risk ---
function BuildingRiskChart({ stats }) {
  const data = [
    { name: 'Konut', affected: stats.affectedBuildingsByType?.konut || 0, total: stats.totalBuildingsByType?.konut || 0 },
    { name: 'Ticari', affected: stats.affectedBuildingsByType?.ticari || 0, total: stats.totalBuildingsByType?.ticari || 0 },
    { name: 'Kamu', affected: stats.affectedBuildingsByType?.kamu || 0, total: stats.totalBuildingsByType?.kamu || 0 },
  ];
  return (
    <div style={cardStyle}>
      {sectionTitle('Etkilenen Bina Tipleri', P.bina)}
      <ResponsiveContainer width="100%" height={170}>
        <BarChart data={data} barGap={6} margin={{ top: 5, right: 10, left: 0, bottom: 5 }}>
          <CartesianGrid {...gridStyle} />
          <XAxis dataKey="name" tick={{ ...axisTickStyle, fontSize: 11 }} axisLine={axisLineStyle} />
          <YAxis tick={axisTickStyle} axisLine={axisLineStyle} />
          <RTooltip contentStyle={tooltipStyle} />
          <Legend wrapperStyle={legendStyle} />
          <Bar dataKey="total" fill={P.border} name="Toplam" radius={[4,4,0,0]} fillOpacity={0.6} />
          <Bar dataKey="affected" fill={P.danger} name="Etkilenen" radius={[4,4,0,0]} fillOpacity={0.85} />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

// --- Derinlik Dagilimi ---
function DepthDistChart({ stats }) {
  const dist = stats.depthDistribution || {};
  const data = [
    { name: '0-50', value: dist.d0_50 || 0, color: P.d1, label: '0-50 cm' },
    { name: '50-100', value: dist.d50_100 || 0, color: P.d2, label: '50-100 cm' },
    { name: '100-200', value: dist.d100_200 || 0, color: P.d3, label: '100-200 cm' },
    { name: '200+', value: dist.d200_plus || 0, color: P.d4, label: '200+ cm' },
  ].filter(d => d.value > 0);
  if (data.length === 0) data.push({ name: '-', value: 1, color: P.safe, label: 'Taskin Yok' });

  return (
    <div style={cardStyle}>
      {sectionTitle('Su Derinlik Dagilimi', P.depth)}
      <ResponsiveContainer width="100%" height={140}>
        <PieChart>
          <Pie data={data} dataKey="value" cx="50%" cy="50%"
            outerRadius={55} innerRadius={24} paddingAngle={3}
            label={false}
            stroke={P.bg} strokeWidth={2}
          >
            {data.map((d, i) => <Cell key={i} fill={d.color} />)}
          </Pie>
          <RTooltip contentStyle={tooltipStyle}
            formatter={(v, _n, entry) => [v, entry.payload.label || entry.payload.name]} />
        </PieChart>
      </ResponsiveContainer>
      {/* Lejant — pasta altinda */}
      <div style={{
        display: 'flex', justifyContent: 'center', flexWrap: 'wrap',
        gap: '6px 14px', marginTop: 4,
      }}>
        {data.map((d, i) => (
          <div key={i} style={{ display: 'flex', alignItems: 'center', gap: 5 }}>
            <div style={{
              width: 8, height: 8, borderRadius: 2,
              background: d.color, flexShrink: 0,
            }} />
            <span style={{ fontSize: 10, color: P.label, whiteSpace: 'nowrap' }}>
              {d.label} <span style={{ color: P.text, fontWeight: 600 }}>{d.value}</span>
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}

// --- Bolgesel Nufus Riski ---
function PopulationRiskChart({ stats }) {
  const clusters = (stats.clusterStats || []).filter(c => c.total > 0);
  const data = clusters.map(c => ({
    name: c.name.length > 12 ? c.name.slice(0, 12) + '..' : c.name,
    risk: c.affPop,
    guvenli: c.pop - c.affPop,
  }));

  return (
    <div style={cardStyle}>
      {sectionTitle('Bolgesel Nufus Riski', P.nufus)}
      <ResponsiveContainer width="100%" height={180}>
        <BarChart data={data} layout="vertical" barGap={2} margin={{ top: 5, right: 10, left: 0, bottom: 5 }}>
          <CartesianGrid {...gridStyle} />
          <XAxis type="number" tick={axisTickStyle} axisLine={axisLineStyle} />
          <YAxis dataKey="name" type="category" tick={{ ...axisTickStyle, fontSize: 9 }} width={85} axisLine={axisLineStyle} />
          <RTooltip contentStyle={tooltipStyle} />
          <Legend wrapperStyle={legendStyle} />
          <Bar dataKey="guvenli" stackId="a" fill={P.safe} name="Guvenli" fillOpacity={0.6} />
          <Bar dataKey="risk" stackId="a" fill={P.danger} name="Risk" radius={[0,4,4,0]} fillOpacity={0.85} />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

// --- Zaman Serisi ---
function TimeSeriesChart({ timeHistory }) {
  const data = (timeHistory || []).filter((_, i) => i % 2 === 0);
  if (data.length < 2) return null;

  return (
    <div style={cardStyle}>
      {sectionTitle('Zaman Serisi Analizi', P.nufus)}
      <ResponsiveContainer width="100%" height={190}>
        <AreaChart data={data} margin={{ top: 5, right: 10, left: 0, bottom: 20 }}>
          <defs>
            <linearGradient id="gradPop" x1="0" y1="0" x2="0" y2="1">
              <stop offset="5%" stopColor={P.nufus} stopOpacity={0.3} />
              <stop offset="95%" stopColor={P.nufus} stopOpacity={0.02} />
            </linearGradient>
            <linearGradient id="gradBldg" x1="0" y1="0" x2="0" y2="1">
              <stop offset="5%" stopColor={P.bina} stopOpacity={0.25} />
              <stop offset="95%" stopColor={P.bina} stopOpacity={0.02} />
            </linearGradient>
          </defs>
          <CartesianGrid {...gridStyle} />
          <XAxis dataKey="hour" tick={axisTickStyle} axisLine={axisLineStyle}
            label={{ value: 'Saat', position: 'insideBottom', offset: -12, fill: P.textDim, fontSize: 9 }} />
          <YAxis tick={axisTickStyle} axisLine={axisLineStyle} />
          <RTooltip contentStyle={tooltipStyle} />
          <Legend wrapperStyle={legendStyle} />
          <Area type="monotone" dataKey="affectedPop" stroke={P.nufus} fill="url(#gradPop)"
            strokeWidth={2} name="Risk Nufus" />
          <Area type="monotone" dataKey="affectedBldg" stroke={P.bina} fill="url(#gradBldg)"
            strokeWidth={2} name="Etk. Bina" />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
}

// --- Dere Debi ---
function RiverDischargeChart({ stats }) {
  const discharges = stats.riverDischarges || {};
  const data = Object.values(discharges).map(d => ({
    name: d.name.length > 14 ? d.name.slice(0, 14) + '..' : d.name,
    debi: d.discharge,
    kapasite: d.capacity,
  }));
  if (data.length === 0) return null;

  return (
    <div style={cardStyle}>
      {sectionTitle('Dere Debi Durumu (m\u00b3/s)', P.debi)}
      <ResponsiveContainer width="100%" height={160}>
        <BarChart data={data} barGap={6} margin={{ top: 5, right: 10, left: 0, bottom: 5 }}>
          <CartesianGrid {...gridStyle} />
          <XAxis dataKey="name" tick={{ ...axisTickStyle, fontSize: 9 }} axisLine={axisLineStyle} />
          <YAxis tick={axisTickStyle} axisLine={axisLineStyle} />
          <RTooltip contentStyle={tooltipStyle} />
          <Legend wrapperStyle={legendStyle} />
          <Bar dataKey="kapasite" fill={P.border} name="Kapasite" radius={[4,4,0,0]} fillOpacity={0.6} />
          <Bar dataKey="debi" fill={P.debi} name="Anlik Debi" radius={[4,4,0,0]} fillOpacity={0.85} />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

// --- Hasar ---
function DamageChart({ timeHistory }) {
  const data = (timeHistory || []).filter((_, i) => i % 3 === 0);
  if (data.length < 2) return null;

  return (
    <div style={cardStyle}>
      {sectionTitle('Tahmini Hasar (Milyon TL)', P.hasar)}
      <ResponsiveContainer width="100%" height={160}>
        <AreaChart data={data} margin={{ top: 5, right: 10, left: 0, bottom: 5 }}>
          <defs>
            <linearGradient id="gradHasar" x1="0" y1="0" x2="0" y2="1">
              <stop offset="5%" stopColor={P.hasar} stopOpacity={0.3} />
              <stop offset="95%" stopColor={P.hasar} stopOpacity={0.02} />
            </linearGradient>
          </defs>
          <CartesianGrid {...gridStyle} />
          <XAxis dataKey="hour" tick={axisTickStyle} axisLine={axisLineStyle} />
          <YAxis tick={axisTickStyle} axisLine={axisLineStyle}
            tickFormatter={v => (v / 1e6).toFixed(0)} />
          <RTooltip contentStyle={tooltipStyle}
            formatter={(v) => [(v / 1e6).toFixed(2) + 'M TL', 'Hasar']} />
          <Area type="monotone" dataKey="damage" stroke={P.hasar} fill="url(#gradHasar)"
            strokeWidth={2} name="Hasar" />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
}

// --- Kritik POI ---
function CriticalPOITable({ stats }) {
  const pois = stats.affectedPOIs || [];
  return (
    <div style={cardStyle}>
      {sectionTitle('Kritik Altyapi Durumu', P.danger)}
      {pois.length === 0 ? (
        <div style={{
          fontSize: 12, color: P.safe, textAlign: 'center', padding: '12px 0',
          background: `${P.safe}10`, borderRadius: 6,
        }}>
          Tum kritik noktalar guvenli
        </div>
      ) : (
        <div style={{ maxHeight: 130, overflowY: 'auto' }}>
          {pois.map((p, idx) => (
            <div key={p.id} style={{
              display: 'flex', justifyContent: 'space-between', alignItems: 'center',
              padding: '6px 10px', fontSize: 11,
              background: idx % 2 === 0 ? `${P.bgCard}88` : 'transparent',
              borderRadius: 5,
            }}>
              <span style={{ color: P.text }}>{p.icon} {p.name}</span>
              <span style={{
                background: `${P.danger}20`, color: P.danger,
                padding: '2px 8px', borderRadius: 4, fontSize: 9, fontWeight: 700,
                border: `1px solid ${P.danger}33`,
              }}>RISK</span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

// --- Model Bilgisi ---
function ModelInfoCard() {
  const rows = [
    ['Model Tipi', '2D Unsteady Flow'],
    ['Denklem', 'Saint-Venant (Full Momentum)'],
    ['Cozum', 'Manning + Hidrograf'],
    ['Ciktilar', 'Depth / Velocity / WSE'],
    ['Kesit Sayisi', '6 adet (Reference Lines)'],
  ];
  return (
    <div style={cardStyle}>
      {sectionTitle('HEC-RAS Model Parametreleri', P.textDim)}
      {rows.map(([k, v]) => (
        <div key={k} style={{
          display: 'flex', justifyContent: 'space-between',
          padding: '3px 0', fontSize: 10, borderBottom: `1px solid ${P.border}22`,
        }}>
          <span style={{ color: P.tick }}>{k}</span>
          <span style={{ color: P.label, fontWeight: 500 }}>{v}</span>
        </div>
      ))}
    </div>
  );
}

// --- ANA CHART PANELI ---
export default function Charts({ stats, timeHistory }) {
  return (
    <div style={{
      width: 400, flexShrink: 0,
      background: 'linear-gradient(180deg, rgba(15,23,42,0.92), rgba(15,23,42,0.88))',
      backdropFilter: 'blur(16px)', WebkitBackdropFilter: 'blur(16px)',
      borderLeft: `1px solid ${P.border}88`,
      overflowY: 'auto', padding: '0 12px 14px',
    }}>
      {/* Baslik */}
      <div style={{
        position: 'sticky', top: 0, zIndex: 10,
        background: 'rgba(15,23,42,0.97)',
        backdropFilter: 'blur(10px)', WebkitBackdropFilter: 'blur(10px)',
        padding: '16px 4px 12px',
        borderBottom: `1px solid ${P.border}44`,
        marginBottom: 12,
      }}>
        <div style={{
          fontSize: 14, fontWeight: 800, textTransform: 'uppercase',
          letterSpacing: 1.5,
          background: `linear-gradient(135deg, ${P.debi}, ${P.depth})`,
          WebkitBackgroundClip: 'text', WebkitTextFillColor: 'transparent',
          backgroundClip: 'text',
        }}>
          HEC-RAS Analiz & Raporlama
        </div>
        <div style={{ fontSize: 9, color: P.tick, marginTop: 3, letterSpacing: 0.5 }}>
          2D Unsteady Flow Analysis — Depth / Velocity / WSE
        </div>
        <div style={{
          height: 2, marginTop: 10,
          background: `linear-gradient(90deg, ${P.debi}, ${P.depth}44, transparent)`,
          borderRadius: 1,
        }} />
      </div>

      <HydrographChart timeHistory={timeHistory} />
      <SectionAnalysisChart stats={stats} />
      <BuildingRiskChart stats={stats} />
      <DepthDistChart stats={stats} />
      <PopulationRiskChart stats={stats} />
      <RiverDischargeChart stats={stats} />
      <TimeSeriesChart timeHistory={timeHistory} />
      <DamageChart timeHistory={timeHistory} />
      <CriticalPOITable stats={stats} />
      <ModelInfoCard />
    </div>
  );
}
