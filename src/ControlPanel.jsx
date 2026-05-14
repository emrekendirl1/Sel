import { RIVERS } from './simulation';

const INTENSITY_LEVELS = [
  { label: 'Hafif', mm: 5, color: '#22c55e' },
  { label: 'Orta', mm: 15, color: '#84cc16' },
  { label: 'Siddetli', mm: 35, color: '#eab308' },
  { label: 'Cok Siddetli', mm: 65, color: '#f97316' },
  { label: 'Asiri', mm: 100, color: '#ef4444' },
];

const PERMEABILITY_LEVELS = [
  { label: 'Killi (Dusuk)', value: 0.15 },
  { label: 'Kumlu (Orta)', value: 0.45 },
  { label: 'Gevsek (Yuksek)', value: 0.70 },
];

const ROUGHNESS_LEVELS = [
  { label: 'Beton Kanal', n: 0.013 },
  { label: 'Dogal Yatak', n: 0.035 },
  { label: 'Bitki Ortulu', n: 0.060 },
];

const LAYER_LABELS = {
  showBuildings: 'Binalar', showPOIs: 'Onemli Noktalar',
  showRivers: 'Dere Yataklari', showFlood: 'Taskin Alani',
};

function Toggle({ checked, onChange }) {
  return (
    <div onClick={onChange} style={{
      width: 32, height: 17, borderRadius: 9, position: 'relative', cursor: 'pointer',
      background: checked ? '#3b82f6' : '#1a2029',
      border: `1px solid ${checked ? 'rgba(59,130,246,0.5)' : '#2a3040'}`,
      transition: 'all 0.2s ease', flexShrink: 0,
    }}>
      <div style={{
        width: 13, height: 13, borderRadius: '50%',
        background: '#fff', position: 'absolute', top: 1,
        left: checked ? 16 : 1, transition: 'left 0.2s ease',
      }} />
    </div>
  );
}

const s = {
  panel: {
    background: 'rgba(18, 23, 30, 0.85)',
    backdropFilter: 'blur(12px)', WebkitBackdropFilter: 'blur(12px)',
    borderRight: '1px solid rgba(42, 48, 64, 0.6)',
    width: 300, display: 'flex', flexDirection: 'column',
    overflow: 'hidden', flexShrink: 0,
  },
  header: {
    padding: '16px 18px', position: 'relative',
    borderBottom: '1px solid rgba(42, 48, 64, 0.6)',
    background: 'linear-gradient(180deg, rgba(22, 29, 39, 0.95), rgba(18, 23, 30, 0.9))',
  },
  accent: {
    position: 'absolute', bottom: 0, left: 18, right: 18, height: 1,
    background: 'linear-gradient(90deg, transparent, #3b82f6, transparent)', opacity: 0.4,
  },
  scrollArea: { flex: 1, overflowY: 'auto', overflowX: 'hidden' },
  section: { padding: '12px 16px', borderBottom: '1px solid rgba(26, 32, 41, 0.8)' },
  sTitle: {
    fontSize: 10, fontWeight: 700, textTransform: 'uppercase',
    letterSpacing: 1.2, color: '#5a6478', marginBottom: 10,
    paddingLeft: 10, borderLeft: '2px solid #3b82f6',
  },
  group: { marginBottom: 10 },
  label: {
    fontSize: 12, color: '#8892a4', marginBottom: 4,
    display: 'flex', justifyContent: 'space-between',
  },
  val: { color: '#60a5fa', fontWeight: 600 },
  hint: { fontSize: 9, color: '#4a5568', marginTop: 2, fontStyle: 'italic' },
  iBar: { display: 'flex', gap: 2, marginTop: 4, height: 4 },
  iSeg: (on, c) => ({ flex: 1, borderRadius: 2, background: c, opacity: on ? 1 : 0.2, transition: 'opacity 0.2s' }),
  btn: {
    flex: 1, padding: '9px 8px', border: 'none', borderRadius: 6,
    fontSize: 13, fontWeight: 600, cursor: 'pointer', transition: 'all 0.2s',
  },
  stat: {
    display: 'flex', justifyContent: 'space-between', alignItems: 'center',
    padding: '5px 0', borderBottom: '1px solid rgba(26, 32, 41, 0.6)',
  },
  statL: { fontSize: 11, color: '#5a6478' },
  statV: (c) => ({ fontSize: 14, fontWeight: 700, color: c || '#e2e8f0' }),
  risk: (lv) => ({
    display: 'inline-block', padding: '2px 8px', borderRadius: 4,
    fontSize: 11, fontWeight: 700, textTransform: 'uppercase',
    background: lv === 'cokYuksek' ? '#7f1d1d' : lv === 'yuksek' ? '#7c2d12' : lv === 'orta' ? '#713f12' : '#1e3a5f',
    color: lv === 'cokYuksek' ? '#fca5a5' : lv === 'yuksek' ? '#fdba74' : lv === 'orta' ? '#fde047' : '#93c5fd',
  }),
  toggle: {
    display: 'flex', alignItems: 'center', justifyContent: 'space-between',
    fontSize: 12, color: '#8892a4', padding: '4px 0', cursor: 'pointer',
  },
};

export default function ControlPanel({
  duration, setDuration, intensityIdx, setIntensityIdx,
  selectedRiver, setSelectedRiver,
  onCompute, onReset, computed, animating,
  stats, tileLayer, setTileLayer,
  layers, setLayers,
  soilPermeability, setSoilPermeability,
  soilSaturation, setSoilSaturation,
  urbanization, setUrbanization,
  manningN, setManningN,
}) {
  const int = INTENSITY_LEVELS[intensityIdx];
  const locked = computed || animating;

  const permIdx = PERMEABILITY_LEVELS.findIndex(p => p.value === soilPermeability);
  const roughIdx = ROUGHNESS_LEVELS.findIndex(r => r.n === manningN);

  const riskLabel = {
    cokYuksek: 'Cok Yuksek', yuksek: 'Yuksek', orta: 'Orta', dusuk: 'Dusuk',
  };

  return (
    <div style={s.panel}>
      {/* Header */}
      <div style={s.header}>
        <div style={{ fontSize: 14, fontWeight: 700, color: '#e2e8f0', letterSpacing: 0.8 }}>
          RIZE SEL SIMULASYONU
        </div>
        <div style={{ fontSize: 10, color: '#5a6478', marginTop: 3, letterSpacing: 0.5 }}>
          Dijital Ikiz Karar Destek Sistemi
        </div>
        <div style={s.accent} />
      </div>

      <div style={s.scrollArea}>
        {/* Yagis Ayarlari */}
        <div style={s.section}>
          <div style={s.sTitle}>Yagis Ayarlari</div>
          <div style={s.group}>
            <div style={s.label}>
              <span>Sure</span>
              <span style={s.val}>{duration} saat</span>
            </div>
            <input type="range" min={1} max={72} step={1} value={duration}
              onChange={e => setDuration(Number(e.target.value))} disabled={locked} />
          </div>
          <div style={s.group}>
            <div style={s.label}>
              <span>Siddet</span>
              <span style={{ ...s.val, color: int.color }}>{int.label} ({int.mm} mm/sa)</span>
            </div>
            <input type="range" min={0} max={4} step={1} value={intensityIdx}
              onChange={e => setIntensityIdx(Number(e.target.value))} disabled={locked} />
            <div style={s.iBar}>
              {INTENSITY_LEVELS.map((lv, i) => (
                <span key={i} style={s.iSeg(i <= intensityIdx, lv.color)} />
              ))}
            </div>
          </div>
          <div style={{
            background: '#0a0e14', border: '1px solid #2a3040', borderRadius: 6,
            padding: '6px 10px', display: 'flex', justifyContent: 'space-between',
            alignItems: 'center', marginTop: 2,
          }}>
            <span style={{ fontSize: 11, color: '#5a6478' }}>Toplam Yagis</span>
            <span style={{ fontSize: 13, fontWeight: 700, color: '#60a5fa' }}>
              {duration * int.mm} mm
            </span>
          </div>
        </div>

        {/* Zemin & Arazi */}
        <div style={s.section}>
          <div style={s.sTitle}>Zemin & Arazi</div>
          <div style={s.group}>
            <div style={s.label}>
              <span>Zemin Gecirgenligi</span>
              <span style={s.val}>{PERMEABILITY_LEVELS[permIdx >= 0 ? permIdx : 1].label}</span>
            </div>
            <input type="range" min={0} max={2} step={1} value={permIdx >= 0 ? permIdx : 1}
              onChange={e => setSoilPermeability(PERMEABILITY_LEVELS[Number(e.target.value)].value)}
              disabled={locked} />
            <div style={s.hint}>Killi zemin daha cok yuzey akisi olusturur</div>
          </div>
          <div style={s.group}>
            <div style={s.label}>
              <span>Zemin Doygunlugu</span>
              <span style={s.val}>{Math.round(soilSaturation * 100)}%</span>
            </div>
            <input type="range" min={0} max={100} step={5}
              value={Math.round(soilSaturation * 100)}
              onChange={e => setSoilSaturation(Number(e.target.value) / 100)}
              disabled={locked} />
            <div style={s.hint}>Yuksek doygunluk → infiltrasyon azalir</div>
          </div>
          <div style={s.group}>
            <div style={s.label}>
              <span>Kentlesme Orani</span>
              <span style={s.val}>{Math.round(urbanization * 100)}%</span>
            </div>
            <input type="range" min={0} max={100} step={5}
              value={Math.round(urbanization * 100)}
              onChange={e => setUrbanization(Number(e.target.value) / 100)}
              disabled={locked} />
            <div style={s.hint}>Asfalt/beton orani arttikca akis katsayisi yukselir</div>
          </div>
          <div style={s.group}>
            <div style={s.label}>
              <span>Kanal Puruzlulugu</span>
              <span style={s.val}>{ROUGHNESS_LEVELS[roughIdx >= 0 ? roughIdx : 1].label}</span>
            </div>
            <input type="range" min={0} max={2} step={1} value={roughIdx >= 0 ? roughIdx : 1}
              onChange={e => setManningN(ROUGHNESS_LEVELS[Number(e.target.value)].n)}
              disabled={locked} />
            <div style={s.hint}>Puruzlu kanal → su yavaslar, genis yayilir</div>
          </div>
        </div>

        {/* Sel Kaynagi */}
        <div style={s.section}>
          <div style={s.sTitle}>Sel Kaynagi</div>
          <select className="pro-select" value={selectedRiver}
            onChange={e => setSelectedRiver(e.target.value)} disabled={locked}>
            <option value="all">Tum Bolgede Yagis</option>
            {RIVERS.map(r => (
              <option key={r.id} value={r.id}>{r.name}</option>
            ))}
          </select>
        </div>

        {/* Hesapla / Temizle */}
        <div style={s.section}>
          <div style={{ display: 'flex', gap: 8 }}>
            {animating ? (
              <button style={{
                ...s.btn, background: 'linear-gradient(135deg, #1e3a5f, #1e40af)',
                color: '#93c5fd', cursor: 'default', opacity: 0.9,
              }} disabled>
                Hesaplaniyor...
              </button>
            ) : computed ? (
              <button style={{
                ...s.btn, background: '#1a2029', color: '#c9d1d9',
                border: '1px solid #2a3040',
              }} onClick={onReset}>
                Temizle
              </button>
            ) : (
              <button style={{
                ...s.btn,
                background: 'linear-gradient(135deg, #166534, #15803d)',
                color: '#fff', fontSize: 14,
                border: '1px solid rgba(34, 197, 94, 0.3)',
                boxShadow: '0 2px 12px rgba(34, 197, 94, 0.15)',
              }} onClick={onCompute}>
                Hesapla
              </button>
            )}
          </div>
        </div>

        {/* Tasma Seviyesi */}
        {(() => {
          const discharges = stats.riverDischarges || {};
          const riverInfo = selectedRiver === 'all'
            ? Object.values(discharges)
            : Object.values(discharges).filter(d => {
                const rv = RIVERS.find(r => r.id === selectedRiver);
                return rv && d.name === rv.name;
              });
          if (riverInfo.length === 0) return null;

          return (
            <div style={s.section}>
              <div style={s.sTitle}>Tasma Seviyesi</div>
              {riverInfo.map((rd, idx) => {
                const overflowPct = rd.overflow * 100;
                const ratio = rd.discharge / rd.capacity;
                const fillPct = Math.min(ratio * 100, 100);
                const overflowFillPct = ratio > 1 ? Math.min((ratio - 1) * 100, 100) : 0;
                const gaugeColor = ratio >= 2.0 ? '#ef4444' : ratio >= 1.5 ? '#f97316' : ratio >= 1.0 ? '#eab308' : '#22c55e';
                const isOverflow = rd.overflow > 0;

                return (
                  <div key={idx} style={{ marginBottom: 14 }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
                      <span style={{ fontSize: 13, fontWeight: 600, color: '#e2e8f0' }}>{rd.name}</span>
                      {isOverflow && (
                        <span style={{
                          fontSize: 10, fontWeight: 700, padding: '2px 7px', borderRadius: 4,
                          background: gaugeColor === '#ef4444' ? '#7f1d1d' : gaugeColor === '#f97316' ? '#7c2d12' : '#713f12',
                          color: gaugeColor === '#ef4444' ? '#fca5a5' : gaugeColor === '#f97316' ? '#fdba74' : '#fde047',
                        }}>TASIYOR</span>
                      )}
                    </div>

                    <div style={{
                      background: '#0a0e14', border: '1px solid #2a3040', borderRadius: 8,
                      padding: 10,
                    }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 6 }}>
                        <span style={{ fontSize: 10, color: '#5a6478' }}>Debi</span>
                        <span style={{ fontSize: 12, fontWeight: 700, color: gaugeColor }}>{rd.discharge} m³/s</span>
                      </div>
                      <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 8 }}>
                        <span style={{ fontSize: 10, color: '#5a6478' }}>Kapasite</span>
                        <span style={{ fontSize: 12, fontWeight: 600, color: '#8892a4' }}>{rd.capacity} m³/s</span>
                      </div>

                      <div style={{ position: 'relative', height: 28, background: '#1a2029', borderRadius: 6, overflow: 'hidden', border: '1px solid #2a3040' }}>
                        <div style={{
                          position: 'absolute', left: 0, top: 0, bottom: 0,
                          width: `${fillPct}%`, borderRadius: 5,
                          background: isOverflow
                            ? `linear-gradient(90deg, #0077b6, ${gaugeColor})`
                            : 'linear-gradient(90deg, #0077b6, #00b4d8)',
                        }} />
                        {overflowFillPct > 0 && (
                          <div style={{
                            position: 'absolute', left: 0, top: 0, bottom: 0,
                            width: `${Math.min(overflowFillPct + 100, 100)}%`, borderRadius: 5,
                            background: `linear-gradient(90deg, transparent ${100 - overflowFillPct}%, ${gaugeColor} 100%)`,
                            opacity: 0.6,
                          }} />
                        )}
                        {ratio > 0.3 && (
                          <div style={{
                            position: 'absolute', top: 0, bottom: 0,
                            left: `${Math.min(100 / ratio, 100)}%`,
                            width: 2, background: '#fff', opacity: 0.8, zIndex: 2,
                          }} />
                        )}
                        <div style={{
                          position: 'absolute', inset: 0, display: 'flex', alignItems: 'center',
                          justifyContent: 'center', fontSize: 11, fontWeight: 700,
                          color: '#fff', textShadow: '0 1px 3px rgba(0,0,0,0.8)', zIndex: 3,
                        }}>
                          %{Math.round(ratio * 100)}
                        </div>
                      </div>

                      <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: 4 }}>
                        <span style={{ fontSize: 9, color: '#5a6478' }}>0%</span>
                        <span style={{ fontSize: 9, color: '#5a6478' }}>| Kapasite</span>
                        <span style={{ fontSize: 9, color: '#5a6478' }}>Tasma</span>
                      </div>

                      {isOverflow && (
                        <div style={{
                          marginTop: 8, textAlign: 'center', padding: '6px 0',
                          background: gaugeColor === '#ef4444' ? 'rgba(239,68,68,0.12)' : 'rgba(249,115,22,0.12)',
                          borderRadius: 6, border: `1px solid ${gaugeColor}33`,
                        }}>
                          <span style={{ fontSize: 20, fontWeight: 800, color: gaugeColor }}>
                            +{overflowPct.toFixed(0)}%
                          </span>
                          <span style={{ fontSize: 11, color: '#8892a4', marginLeft: 6 }}>tasma</span>
                          <div style={{ fontSize: 10, color: '#5a6478', marginTop: 2 }}>
                            Kapasitenin {ratio.toFixed(1)} kati su akisi
                          </div>
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          );
        })()}

        {/* Simulasyon Fazi */}
        {stats.phase && stats.phase.id !== 'dry' && (
          <div style={s.section}>
            <div style={s.sTitle}>Simulasyon Fazi</div>
            <div style={{
              display: 'flex', alignItems: 'center', gap: 8, padding: '6px 10px',
              background: `${stats.phase.color}15`, border: `1px solid ${stats.phase.color}33`,
              borderRadius: 6,
            }}>
              <div style={{
                width: 8, height: 8, borderRadius: '50%', background: stats.phase.color,
                boxShadow: `0 0 6px ${stats.phase.color}88`,
              }} />
              <span style={{ fontSize: 12, fontWeight: 700, color: stats.phase.color }}>
                {stats.phase.name}
              </span>
              <span style={{ fontSize: 10, color: '#5a6478', marginLeft: 'auto' }}>
                HF: {(stats.hydrographFactor * 100).toFixed(0)}%
              </span>
            </div>
          </div>
        )}

        {/* Sonuclar */}
        <div style={s.section}>
          <div style={s.sTitle}>Sonuclar</div>
          <div style={s.stat}>
            <span style={s.statL}>Risk Seviyesi</span>
            <span style={s.risk(stats.riskLevel)}>{riskLabel[stats.riskLevel] || 'Dusuk'}</span>
          </div>
          <div style={s.stat}>
            <span style={s.statL}>Toplam Yagis</span>
            <span style={s.statV('#60a5fa')}>{stats.totalRainfall} mm</span>
          </div>
          <div style={s.stat}>
            <span style={s.statL}>Maks. Derinlik</span>
            <span style={s.statV(stats.maxDepth > 2 ? '#ef4444' : stats.maxDepth > 1 ? '#f97316' : '#60a5fa')}>
              {stats.maxDepth} m
            </span>
          </div>
          <div style={s.stat}>
            <span style={s.statL}>Maks. Hiz (Manning)</span>
            <span style={s.statV(stats.maxVelocity > 4 ? '#ef4444' : stats.maxVelocity > 2 ? '#f97316' : '#60a5fa')}>
              {stats.maxVelocity} m/s
            </span>
          </div>
          <div style={s.stat}>
            <span style={s.statL}>Ort. Hiz</span>
            <span style={s.statV('#8892a4')}>{stats.avgVelocity} m/s</span>
          </div>
          <div style={s.stat}>
            <span style={s.statL}>Etk. Bina</span>
            <span style={s.statV(stats.affectedBuildings > 50 ? '#ef4444' : '#e2e8f0')}>
              {stats.affectedBuildings} / {stats.totalBuildings}
            </span>
          </div>
          <div style={s.stat}>
            <span style={s.statL}>Risk Nufus</span>
            <span style={s.statV(stats.affectedPopulation > 1000 ? '#ef4444' : '#e2e8f0')}>
              {stats.affectedPopulation.toLocaleString('tr-TR')}
            </span>
          </div>
          <div style={s.stat}>
            <span style={s.statL}>Tasma Orani</span>
            <span style={s.statV(stats.overflowPct >= 50 ? '#ef4444' : stats.overflowPct > 0 ? '#eab308' : '#22c55e')}>
              %{stats.overflowPct || 0} ({stats.overflowSections || 0}/{stats.totalSections || 0} kesit)
            </span>
          </div>
          <div style={s.stat}>
            <span style={s.statL}>Tah. Hasar</span>
            <span style={s.statV('#f97316')}>
              {(stats.damageEstimateTL / 1000000).toFixed(1)}M TL
            </span>
          </div>
        </div>

        {/* Kesit Analizi (HEC-RAS Reference Lines) */}
        {stats.sectionAnalysis && stats.sectionAnalysis.length > 0 && (
          <div style={s.section}>
            <div style={s.sTitle}>Kesit Analizi (Ref. Lines)</div>
            {stats.sectionAnalysis.map(sec => (
              <div key={sec.id} style={{
                display: 'flex', justifyContent: 'space-between', alignItems: 'center',
                padding: '4px 0', borderBottom: '1px solid rgba(26, 32, 41, 0.6)',
                fontSize: 11,
              }}>
                <div style={{ flex: 1 }}>
                  <div style={{ color: '#8892a4', fontSize: 10 }}>{sec.name}</div>
                  <div style={{ color: '#e2e8f0', fontSize: 11 }}>
                    Su: {sec.waterDepth}m | V: {sec.velocity}m/s
                  </div>
                </div>
                <span style={{
                  fontSize: 9, fontWeight: 700, padding: '2px 6px', borderRadius: 3,
                  background: sec.isOverflow ? '#7f1d1d' : '#0f2e1a',
                  color: sec.isOverflow ? '#fca5a5' : '#6ee7b7',
                }}>
                  {sec.status}
                </span>
              </div>
            ))}
          </div>
        )}

        {/* Harita Katmanlari */}
        <div style={s.section}>
          <div style={s.sTitle}>Harita Katmanlari</div>
          <select className="pro-select" value={tileLayer}
            onChange={e => setTileLayer(e.target.value)} style={{ marginBottom: 8 }}>
            <option value="satellite">Uydu Goruntusu</option>
            <option value="osm">OpenStreetMap</option>
            <option value="topo">Topografik</option>
            <option value="dark">Karanlik Tema</option>
          </select>
          {Object.entries(LAYER_LABELS).map(([key, label]) => (
            <div key={key} style={s.toggle}>
              <span>{label}</span>
              <Toggle checked={layers[key]}
                onChange={() => setLayers(prev => ({ ...prev, [key]: !prev[key] }))} />
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

export { INTENSITY_LEVELS };
