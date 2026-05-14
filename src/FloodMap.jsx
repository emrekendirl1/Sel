import { useMemo, useEffect } from 'react';
import {
  MapContainer, TileLayer, Polyline, Polygon,
  CircleMarker, Popup, Tooltip, useMap,
} from 'react-leaflet';
import { RIVERS, BUILDINGS, POIS, BACKGROUND_STREAMS } from './simulation';

const TILE_LAYERS = {
  satellite: {
    url: 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',
    attr: 'Esri',
  },
  topo: { url: 'https://{s}.tile.opentopomap.org/{z}/{x}/{y}.png', attr: 'OTM' },
  osm: { url: 'https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', attr: 'OSM' },
  dark: { url: 'https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png', attr: 'Carto' },
};

const LABELS_URL = 'https://server.arcgisonline.com/ArcGIS/rest/services/Reference/World_Boundaries_and_Places/MapServer/tile/{z}/{y}/{x}';

const RISK_COLORS = {
  cokYuksek: '#ff1744', yuksek: '#ff6d00', orta: '#ffd600',
  dusuk: '#64b5f6', minimal: '#a5d6ff', yok: '#546e7a',
};

const POI_ICONS = {
  hospital: '#ef4444', school: '#8b5cf6', government: '#3b82f6',
  transport: '#f59e0b', industry: '#78909c', park: '#22c55e', landmark: '#ec4899',
};

const RISK_ORDER = { minimal: 0, dusuk: 1, orta: 2, yuksek: 3, cokYuksek: 4 };

const RISK_BADGES = {
  cokYuksek: { bg: '#7f1d1d', text: '#fca5a5', label: 'COK YUKSEK' },
  yuksek: { bg: '#7c2d12', text: '#fdba74', label: 'YUKSEK' },
  orta: { bg: '#713f12', text: '#fde047', label: 'ORTA' },
  dusuk: { bg: '#1e3a5f', text: '#93c5fd', label: 'DUSUK' },
  minimal: { bg: '#1a2029', text: '#90e0ef', label: 'MINIMAL' },
};

/*
 * Her render sonrasi SVG elemanlarini dogru katman sirasina zorlar.
 * _zSort degeri kucukten buyuge: minimal(0) → cokYuksek(4) → dere(10) → bina(20) → POI(30)
 * bringToFront() her seferinde elemani SVG sonuna tasir,
 * kucukten buyuge cagirilinca en son (en buyuk) en ustte kalir.
 */
function LayerReorderer({ simResult }) {
  const map = useMap();

  useEffect(() => {
    const reorder = () => {
      const sorted = [];
      map.eachLayer(layer => {
        if (layer._zSort !== undefined) sorted.push(layer);
      });
      sorted.sort((a, b) => a._zSort - b._zSort);
      sorted.forEach(l => {
        if (l.bringToFront) l.bringToFront();
      });
    };
    reorder();
  }, [simResult, map]);

  return null;
}

// _zSort atayan yardimci: eventHandlers.add icinde kullanilir
const tagSort = (order) => ({
  add: (e) => { e.target._zSort = order; },
});

export default function FloodMap({
  simResult, tileLayer = 'satellite',
  showBuildings = true, showPOIs = true, showRivers = true,
  showFlood = true, selectedRiver = 'all', stats = {},
}) {
  const visibleRivers = useMemo(() => {
    if (selectedRiver === 'all') return RIVERS;
    return RIVERS.filter(r => r.id === selectedRiver);
  }, [selectedRiver]);

  const buildingData = simResult?.buildingResults || [];
  const floodPolys = simResult?.floodPolygons || [];
  const tile = TILE_LAYERS[tileLayer] || TILE_LAYERS.satellite;

  // Taskin poligonlarini sirala: minimal (en genis) once → cokYuksek (en dar) son
  const sortedFloodPolys = useMemo(() => {
    return [...floodPolys].sort((a, b) =>
      (RISK_ORDER[a.risk] ?? 0) - (RISK_ORDER[b.risk] ?? 0)
    );
  }, [floodPolys]);

  return (
    <MapContainer
      center={[40.98, 40.56]}
      zoom={12}
      style={{ width: '100%', height: '100%' }}
      zoomControl={true}
    >
      <LayerReorderer simResult={simResult} />
      <TileLayer url={tile.url} attribution={tile.attr} maxZoom={19} />
      {tileLayer === 'satellite' && (
        <TileLayer url={LABELS_URL} maxZoom={19} opacity={0.6} />
      )}

      {/* ---- ARKA PLAN DERELERI (OSM gercek veri) ---- */}
      {showRivers && BACKGROUND_STREAMS.map((stream, si) => (
        <Polyline
          key={`bg-stream-${si}`}
          positions={stream}
          pathOptions={{
            color: '#4fc3f7',
            weight: 1,
            opacity: 0.35,
          }}
        />
      ))}

      {/* ---- TASKIN BOLGELERI ---- */}
      {showFlood && sortedFloodPolys.map(fp => {
        const rc = RISK_BADGES[fp.risk] || RISK_BADGES.minimal;
        const depthColor = fp.depth >= 2 ? '#ef4444' : fp.depth >= 1 ? '#f97316' : fp.depth >= 0.5 ? '#eab308' : '#60a5fa';
        const order = RISK_ORDER[fp.risk] ?? 0;

        return (
          <Polygon
            key={fp.id}
            positions={fp.positions}
            pathOptions={{
              color: fp.color,
              fillColor: fp.color,
              fillOpacity: fp.opacity,
              weight: fp.depth >= 2 ? 2 : fp.depth >= 0.5 ? 1.5 : 1,
              opacity: Math.min(0.8, 0.3 + fp.opacity),
              dashArray: fp.risk === 'minimal' || fp.risk === 'dusuk' ? '4 3' : null,
            }}
            eventHandlers={tagSort(order)}
          >
            <Tooltip sticky>
              <div style={{ fontSize: 12, minWidth: 180 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 4 }}>
                  <strong>{fp.label}</strong>
                  <span style={{
                    fontSize: 9, fontWeight: 700, padding: '1px 5px', borderRadius: 3,
                    background: rc.bg, color: rc.text,
                  }}>{rc.label}</span>
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginBottom: 3 }}>
                  <div style={{
                    width: 30, height: 14, borderRadius: 3, border: '1px solid #354055',
                    background: `linear-gradient(to top, ${depthColor} ${Math.min(fp.depth / 3 * 100, 100)}%, #2a3040 ${Math.min(fp.depth / 3 * 100, 100)}%)`,
                  }} />
                  <span style={{ fontWeight: 700, color: depthColor }}>{fp.depth.toFixed(2)} m</span>
                </div>
                {/* HEC-RAS Velocity + WSE */}
                <div style={{ display: 'flex', gap: 10, marginBottom: 3, fontSize: 11 }}>
                  <div>
                    <span style={{ color: '#8892a4' }}>Hiz: </span>
                    <span style={{ color: fp.velocity >= 4 ? '#ef4444' : fp.velocity >= 2 ? '#f97316' : '#60a5fa', fontWeight: 600 }}>
                      {fp.velocity} m/s
                    </span>
                  </div>
                  {fp.wse > 0 && (
                    <div>
                      <span style={{ color: '#8892a4' }}>WSE: </span>
                      <span style={{ color: '#e2e8f0', fontWeight: 600 }}>{fp.wse} m</span>
                    </div>
                  )}
                </div>
                <div style={{ fontSize: 10, color: '#8892a4', borderTop: '1px solid #2a3040', paddingTop: 3, marginTop: 2 }}>
                  {fp.depth >= 2 ? 'Bina giris katini asar' :
                   fp.depth >= 1 ? 'Bodrum katlar sular altinda' :
                   fp.depth >= 0.5 ? 'Yaya gecisi tehlikeli' :
                   fp.depth >= 0.1 ? 'Zemin seviyesinde su birikintisi' : 'Minimal etki'}
                </div>
              </div>
            </Tooltip>
          </Polygon>
        );
      })}

      {/* ---- ANA DERE YATAKLARI ---- */}
      {showRivers && visibleRivers.map(river => {
        const dis = stats.riverDischarges?.[river.id];
        const isOverflow = dis && dis.overflow > 0;
        const ratio = dis ? dis.discharge / dis.capacity : 0;
        const riverColor = isOverflow
          ? (ratio >= 2 ? '#ef4444' : ratio >= 1.5 ? '#f97316' : '#eab308')
          : '#0077b6';
        const riverWeight = isOverflow ? 5 : 3;

        return (
          <span key={river.id}>
            <Polyline
              positions={river.path}
              pathOptions={{ color: riverColor, weight: riverWeight, opacity: 0.9 }}
              eventHandlers={tagSort(10)}
            >
              <Tooltip sticky>
                <div style={{ fontSize: 12, minWidth: 180 }}>
                  <strong style={{ fontSize: 13 }}>{river.name}</strong>
                  <div style={{ fontSize: 10, color: '#8892a4', marginBottom: 2 }}>OpenStreetMap verisi</div>
                  {dis ? (
                    <>
                      <div style={{ margin: '6px 0 4px', borderTop: '1px solid #2a3040', paddingTop: 4 }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 2 }}>
                          <span style={{ color: '#8892a4' }}>Kapasite:</span>
                          <span style={{ fontWeight: 600 }}>{dis.capacity} m³/s</span>
                        </div>
                        <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 4 }}>
                          <span style={{ color: '#8892a4' }}>Anlik Debi:</span>
                          <span style={{ fontWeight: 700, color: isOverflow ? riverColor : '#e2e8f0' }}>{dis.discharge} m³/s</span>
                        </div>
                      </div>
                      <div style={{ height: 8, background: '#2a3040', borderRadius: 4, overflow: 'hidden', marginBottom: 3 }}>
                        <div style={{
                          height: '100%', borderRadius: 4,
                          width: `${Math.min(ratio * 100, 100)}%`,
                          background: isOverflow
                            ? `linear-gradient(90deg, #0077b6, ${riverColor})`
                            : 'linear-gradient(90deg, #0077b6, #00b4d8)',
                        }} />
                      </div>
                      {isOverflow ? (
                        <div style={{
                          textAlign: 'center', padding: '3px 0',
                          background: ratio >= 2 ? '#3b1111' : '#3b2510',
                          borderRadius: 4, fontWeight: 700, color: riverColor,
                        }}>
                          +{(dis.overflow * 100).toFixed(0)}% TASMA
                        </div>
                      ) : (
                        <div style={{ textAlign: 'center', fontSize: 10, color: '#22c55e', fontWeight: 600 }}>
                          Kapasite dahilinde (%{Math.round(ratio * 100)})
                        </div>
                      )}
                    </>
                  ) : (
                    <div style={{ color: '#8892a4', marginTop: 3 }}>Kapasite: {river.capacity} m³/s</div>
                  )}
                </div>
              </Tooltip>
            </Polyline>
            {/* Dallar */}
            {river.branches?.map((br, bi) => (
              <Polyline
                key={`${river.id}-br-${bi}`}
                positions={br.path}
                pathOptions={{
                  color: isOverflow ? riverColor : '#0096c7',
                  weight: isOverflow ? 3 : 2,
                  opacity: 0.7,
                  dashArray: '5 3',
                }}
                eventHandlers={tagSort(10)}
              />
            ))}
          </span>
        );
      })}

      {/* ---- BINALAR (simulasyon sonrasi) ---- */}
      {showBuildings && buildingData.length > 0 && buildingData.map(b => (
        <CircleMarker
          key={b.id}
          center={[b.lat, b.lng]}
          radius={b.isAffected ? 4 : 2.5}
          pathOptions={{
            color: RISK_COLORS[b.risk] || '#546e7a',
            fillColor: RISK_COLORS[b.risk] || '#546e7a',
            fillOpacity: b.isAffected ? 0.9 : 0.2,
            weight: b.isAffected ? 1.5 : 0.5,
          }}
          eventHandlers={tagSort(20)}
        >
          <Tooltip direction="top">
            <strong>{b.cluster}</strong> — {
              b.type === 'konut' ? 'Konut' : b.type === 'ticari' ? 'Ticari' : 'Kamu'
            }
            {b.isAffected ? (
              <span style={{ color: RISK_COLORS[b.risk], fontWeight: 700 }}>
                {' '}| Su: {b.floodDepth.toFixed(2)}m | V: {b.velocity}m/s
              </span>
            ) : (
              <span style={{ color: '#22c55e', fontWeight: 600 }}> | Guvenli</span>
            )}
          </Tooltip>
          <Popup>
            <div style={{ fontSize: 12, lineHeight: 1.6, minWidth: 190 }}>
              <strong>{b.cluster}</strong> — {
                b.type === 'konut' ? 'Konut' : b.type === 'ticari' ? 'Ticari' : 'Kamu'
              }<br/>
              Kat: {b.floors} | Sakin: {b.residents} kisi<br/>
              Kot: {b.elevation}m
              {b.isAffected ? (
                <>
                  <br/>
                  <span style={{ color: RISK_COLORS[b.risk], fontWeight: 700 }}>
                    Derinlik: {b.floodDepth.toFixed(2)}m
                  </span> ({b.floodSource})<br/>
                  <span style={{ color: '#f97316' }}>Hiz: {b.velocity} m/s</span>
                  {b.wse > 0 && <span style={{ color: '#8892a4' }}> | WSE: {b.wse}m</span>}
                  <br/>
                  Hasar: {(b.damage / 1e6).toFixed(2)}M TL
                </>
              ) : (
                <span style={{ color: '#4caf50', fontWeight: 600 }}>Guvenli</span>
              )}
            </div>
          </Popup>
        </CircleMarker>
      ))}

      {/* ---- BINALAR (simulasyon oncesi) ---- */}
      {showBuildings && buildingData.length === 0 && BUILDINGS.map(b => (
        <CircleMarker
          key={b.id}
          center={[b.lat, b.lng]}
          radius={2.5}
          pathOptions={{ color: '#546e7a', fillColor: '#546e7a', fillOpacity: 0.2, weight: 0.5 }}
        >
          <Tooltip direction="top">
            <strong>{b.cluster}</strong> — {b.type}
          </Tooltip>
          <Popup>
            <div style={{ fontSize: 12 }}>
              <strong>{b.cluster}</strong> — {b.type}<br/>
              Kat: {b.floors} | Sakin: {b.residents}
            </div>
          </Popup>
        </CircleMarker>
      ))}

      {/* ---- POI NOKTALARI ---- */}
      {showPOIs && POIS.map(poi => {
        const poiRes = simResult?.poiResults?.find(p => p.id === poi.id);
        const color = POI_ICONS[poi.type] || '#78909c';
        const atRisk = poiRes?.atRisk;

        return (
          <CircleMarker
            key={poi.id}
            center={[poi.lat, poi.lng]}
            radius={atRisk ? 8 : 6}
            pathOptions={{
              color: atRisk ? '#ff1744' : color,
              fillColor: atRisk ? '#ff1744' : color,
              fillOpacity: 0.85,
              weight: atRisk ? 2.5 : 1.5,
            }}
            eventHandlers={tagSort(30)}
          >
            <Tooltip direction="top">
              {poi.icon} {poi.name}
              {atRisk && <span style={{ color: '#ff1744', fontWeight: 700 }}> — RISK</span>}
            </Tooltip>
            <Popup>
              <div style={{ fontSize: 12 }}>
                <strong>{poi.icon} {poi.name}</strong><br/>
                {poi.critical && <span style={{ color: '#ff9800' }}>Kritik Altyapi</span>}
                {poiRes && <><br/>Dereye: {poiRes.distToRiver}m ({poiRes.nearestRiver})</>}
              </div>
            </Popup>
          </CircleMarker>
        );
      })}
    </MapContainer>
  );
}
