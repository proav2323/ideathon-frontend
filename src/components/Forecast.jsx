import { useCallback, useEffect, useState } from 'react';
import Icon from './Icon.jsx';
import { makeT } from '../i18n.js';
import { VILLAGES, villageByName } from '../data.js';
import { getWeather, getPredictions, getTodayPrediction } from '../api.js';
import { num } from '../helpers.js';

function riskKey(level) {
  const v = String(level || '').toLowerCase();
  if (v === 'high') return 'high';
  if (v === 'medium') return 'medium';
  return 'low';
}

const RISK_LABEL = { high: 'High risk', medium: 'Moderate risk', low: 'Low risk' };

export default function Forecast({ loc, onLocChange, crop = 'wheat', lang }) {
  const t = makeT(lang);
  const [weather, setWeather] = useState(null);
  const [preds, setPreds] = useState([]);
  const [today, setToday] = useState(null);
  const [loading, setLoading] = useState(true);
  const [tick, setTick] = useState(0);

  useEffect(() => {
    let on = true;
    setLoading(true);
    getWeather(loc.lat, loc.lng)
      .then((w) => on && setWeather(w))
      .catch(() => {})
      .finally(() => on && setLoading(false));
    return () => { on = false; };
  }, [loc, tick]);

  useEffect(() => {
    let on = true;
    const pc = crop === 'weed' ? 'maize' : crop;
    getPredictions(pc, loc.lat, loc.lng)
      .then((v) => on && setPreds(Array.isArray(v) ? v : []))
      .catch(() => on && setPreds([]));
    getTodayPrediction(pc, loc.lat, loc.lng)
      .then((v) => on && setToday(v))
      .catch(() => on && setToday(null));
    return () => { on = false; };
  }, [crop, loc, tick]);

  const forecastDays = weather?.forecast
    ? weather.forecast.time.slice(0, 5).map((d, i) => ({
        date: d,
        max: weather.forecast.temperature_2m_max?.[i],
        min: weather.forecast.temperature_2m_min?.[i],
        rain: weather.forecast.precipitation_sum?.[i],
        hum: weather.forecast.relative_humidity_2m_mean?.[i],
      }))
    : [];

  const cur = weather?.current_weather;
  const hum = forecastDays.map((d) => Number(d.hum) || 0);
  const peakHum = hum.length ? Math.max(...hum) : Number(cur?.relative_humidity_2m) || 0;
  const rain5 = forecastDays.reduce((a, d) => a + (Number(d.rain) || 0), 0);
  const risks = forecastDays.map((d, i) => {
    const base = preds.find((x) => x.date === d.date);
    const p = i === 0 && today ? { ...base, ...today } : base;
    return riskKey(p?.risk_level || p?.riskLevel);
  });
  const highDays = risks.filter((r) => r === 'high').length;
  const risk = riskKey(today?.risk_level || preds[0]?.risk_level);
  const score = Number(today?.risk_score ?? preds[0]?.risk_score ?? (risk === 'high' ? 75 : risk === 'medium' ? 60 : 25));
  const disease = today?.disease || preds[0]?.disease || (risk === 'low' ? 'Fungal spore watch' : 'Downy mildew & leaf spot watch');
  const scoreText = [Math.round(score * 10) / 10, Math.round(peakHum)].join('%, ') + '%';
  const reasons = today?.reasons?.length ? today.reasons.join(' · ') : '';

  const locale = lang === 'pa' ? 'pa-IN' : lang === 'hi' || lang === 'do' ? 'hi-IN' : 'en-IN';
  const dayName = useCallback((d) => {
    try {
      return new Date(`${d}T00:00:00`).toLocaleDateString(locale, { weekday: 'short' });
    } catch {
      return d;
    }
  }, [locale]);
  const dayNum = (d) => (d ? Number(String(d).slice(8, 10)) : '');

  const refresh = () => setTick((x) => x + 1);
  const locOptions = VILLAGES.filter((v) => v.region.includes('Kathua') || v.id === 'chandigarh' || v.id === 'ludhiana');
  const selectValue = villageByName(loc.name)?.id || '';

  const peak = forecastDays.length ? peakHum : 0;
  const heroTitle = risk === 'high' ? 'High spore risk today — scout your field' : disease;

  return (
    <div className="weather-card">
      <div className="weather-top">
        <div>
          <div className="eyebrow eyebrow--plain">{t('forecast_eyebrow')}</div>
          <h2 className="h2">{t('forecast_title')}</h2>
          <p className="section-sub">{t('forecast_sub')}</p>
        </div>
        <div className="weather-controls">
          <div>
            <label className="field-label" htmlFor="fc-loc">{t('farm_location')}</label>
            <select
              id="fc-loc"
              className="input"
              value={selectValue}
              onChange={(e) => {
                const v = VILLAGES.find((x) => x.id === e.target.value);
                if (v && onLocChange) onLocChange({ lat: v.lat, lng: v.lng, name: v.name });
              }}
            >
              {!selectValue && <option value="">{loc.name}</option>}
              {locOptions.map((v) => <option key={v.id} value={v.id}>{v.name}</option>)}
            </select>
          </div>
          <button type="button" className="input btn-like" onClick={refresh} style={{ display: 'inline-flex', alignItems: 'center', gap: 8, cursor: 'pointer', width: 'auto', fontWeight: 600 }}>
            <Icon name="recycle" size={15} /> {t('refresh')}
          </button>
        </div>
      </div>

      <div className="weather-stats">
        <div><span>{t('peak_humidity')}</span><strong>{num(peak, 0)}%</strong></div>
        <div><span>{t('rain_5day')}</span><strong>{num(rain5, 1)} mm</strong></div>
        <div><span>{t('high_risk_days')}</span><strong>{highDays} / {forecastDays.length || 5}</strong></div>
        <div>
          <span>{t('live_weather')}</span>
          <strong style={{ fontSize: 12.5 }}>{cur?.time ? String(cur.time).slice(11, 16) : '—'} <small>Open-Meteo</small></strong>
        </div>
      </div>

      {loading ? (
        <div className="forecast-grid forecast-grid--skeleton">
          {[0, 1, 2, 3, 4].map((i) => <div key={i} className="skeleton" />)}
        </div>
      ) : forecastDays.length ? (
        <div className="forecast-grid">
          {forecastDays.map((d, i) => {
            const lvl = risks[i] || 'low';
            const h = Number(d.hum) || 0;
            return (
              <article key={d.date} className={`forecast-card ${i === 0 ? 'forecast-card--today' : ''}`}>
                <div className="fc-top">
                  <div className="fc-day">{i === 0 ? t('today') : `${dayName(d.date)} ${dayNum(d.date)}`}</div>
                  <Icon name={lvl === 'low' ? 'sun' : lvl === 'high' ? 'alert' : 'cloud'} size={18} />
                </div>
                <div className="fc-temp">{num(d.max, 0)}° <small>/ {num(d.min, 0)}°</small></div>
                <div className="fc-hum"><span>{t('humidity')}</span><span>{num(h, 0)}%</span></div>
                <div className="fc-bar"><i className={lvl === 'low' ? 'low' : ''} style={{ width: `${Math.min(100, h)}%` }} /></div>
                <div className={`fc-risk ${lvl === 'low' ? 'low' : ''}`}>
                  <span className="fc-dot" /> {RISK_LABEL[lvl]}
                </div>
              </article>
            );
          })}
        </div>
      ) : (
        <div className="empty-box">{t('no_weather')}</div>
      )}

      <div className="risk-panel">
        <div className="risk-panel-top">
          <span className={`risk-chip ${risk === 'low' ? 'low' : risk === 'high' ? 'high' : ''}`}>
            <Icon name="eye" size={13} /> {RISK_LABEL[risk]}
          </span>
          <span>Today · {cur?.weather_note || (weather?.current_weather?.precipitation > 0 ? 'Light rain' : 'Field conditions')}</span>
          <span style={{ fontWeight: 600 }}>Spore Risk Index: {Math.round(score)}/100</span>
        </div>
        <h3>{heroTitle}</h3>
        <p>{reasons || 'High humidity and mild temperature raise fungal spore risk. Walk your rows after dew dries and flag any yellowing leaves early.'}</p>
        <div className="risk-meter"><i style={{ width: `${Math.min(100, Math.max(8, score))}%` }} /></div>
        <div className="risk-meter-note">{Math.round(peak)}% fungal germination line</div>
      </div>
      <div className="source-note">{t('weather_source')}</div>
      {scoreText ? null : null}
    </div>
  );
}
