import React, { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import { CoastalLocation, MarineWeatherData, CatchLogEntry, TideExtremum, TidePoint, TideSourceInfo } from './types';
import { SA_FISHING_LOCATIONS } from './data/saLocations';
import { calculateTidesForDay, getMoonPhaseInfo, getSolunarPeriods } from './utils/tideEngine';
import { fetchMarineWeather, getCachedMarineWeather } from './utils/weatherApi';

import { Header } from './components/Header';
import { TideChart } from './components/TideChart';
import { WeatherWidget } from './components/WeatherWidget';
import { SpeciesGuide } from './components/SpeciesGuide';
import { AiSpeciesIdentifier } from './components/AiSpeciesIdentifier';
import { CatchLogbook } from './components/CatchLogbook';
import { CatchInsights } from './components/CatchInsights';
import { FishingIntelligence } from './components/FishingIntelligence';
import { FishingPlanner } from './components/FishingPlanner';
import { RegulationsView } from './components/RegulationsView';
import { OfflineIndicator } from './components/OfflineIndicator';
import { PilotRegistration } from './components/PilotRegistration';

import { Waves, Sparkles, MapPin, Compass, AlertCircle } from 'lucide-react';

const STORAGE_KEY = 'sa_fishing_logbook_v1';
const WEATHER_REFRESH_MS = 60 * 60 * 1000;
const TIDE_CLOCK_REFRESH_MS = 60 * 1000;

function isStoredCatchEntry(value: unknown): value is CatchLogEntry {
  if (!value || typeof value !== 'object') return false;
  const item = value as Record<string, unknown>;
  return typeof item.id === 'string' && item.id.length > 0 &&
    typeof item.speciesName === 'string' && typeof item.location === 'string' &&
    typeof item.baitOrLure === 'string' && typeof item.tideState === 'string' &&
    typeof item.timestamp === 'string' && !Number.isNaN(Date.parse(item.timestamp)) &&
    (item.lengthCm === undefined || (typeof item.lengthCm === 'number' && Number.isFinite(item.lengthCm))) &&
    (item.weightKg === undefined || (typeof item.weightKg === 'number' && Number.isFinite(item.weightKg))) &&
    (item.notes === undefined || typeof item.notes === 'string') &&
    (item.photoUrl === undefined || typeof item.photoUrl === 'string') &&
    (item.isLegal === undefined || typeof item.isLegal === 'boolean');
}

/* Legacy demo data removed: new installs and existing demo entries now start empty. */

export default function App() {
  const [activeTab, setActiveTab] = useState<'tides' | 'species' | 'ai-identify' | 'logbook' | 'regulations' | 'pilot'>('tides');
  const [selectedLocation, setSelectedLocation] = useState<CoastalLocation>(SA_FISHING_LOCATIONS[1]);
  const [selectedDate, setSelectedDate] = useState<Date>(new Date());
  const [weather, setWeather] = useState<MarineWeatherData | null>(() => getCachedMarineWeather(SA_FISHING_LOCATIONS[1].lat, SA_FISHING_LOCATIONS[1].lon));
  const [weatherLoading, setWeatherLoading] = useState(false);
  const [nowTick, setNowTick] = useState(() => Date.now());
  const [liveTide, setLiveTide] = useState<{ curvePoints: TidePoint[]; extrema: TideExtremum[]; source: TideSourceInfo } | null>(null);

  const storageLoadFailedRef = useRef(false);
  const [catchSaveError, setCatchSaveError] = useState(false);

  const [catches, setCatches] = useState<CatchLogEntry[]>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (saved) {
        const parsed: unknown = JSON.parse(saved);
        if (!Array.isArray(parsed)) {
          storageLoadFailedRef.current = true;
          return [];
        }
        if (!parsed.every(isStoredCatchEntry)) {
          storageLoadFailedRef.current = true;
          return [];
        }
        return parsed.filter((entry) => !entry.id.startsWith('sample-'));
      }
    } catch (e) {
      console.error('Failed to parse saved catches:', e);
      storageLoadFailedRef.current = true;
    }
    // Fresh installs start empty so Fishing Intelligence is based only on the angler's real catches.
    // Also remove the old built-in demo catches from existing local storage.
    return [];
  });

  useEffect(() => {
    // Never overwrite an unreadable existing logbook with an empty array.
    if (storageLoadFailedRef.current) return;
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(catches));
      setCatchSaveError(false);
    } catch (e) {
      console.error('Failed to save catches:', e);
      setCatchSaveError(true);
    }
  }, [catches]);

  // Keep the "NOW" tide status and current tide trend moving while the app stays open.
  useEffect(() => {
    const timer = window.setInterval(() => setNowTick(Date.now()), TIDE_CLOCK_REFRESH_MS);
    return () => window.clearInterval(timer);
  }, []);

  const modelTideData = useMemo(() => calculateTidesForDay(selectedLocation, selectedDate), [selectedLocation, selectedDate, nowTick]);
  useEffect(() => {
    let cancelled = false;
    // Never display a previous location/date as if it were the new live source while a request is in flight.
    setLiveTide(null);
    const start = new Date(selectedDate); start.setHours(0, 0, 0, 0);
    const end = new Date(start); end.setDate(end.getDate() + 1);
    fetch(`/api/tides?lat=${selectedLocation.lat}&lon=${selectedLocation.lon}&start=${encodeURIComponent(start.toISOString())}&end=${encodeURIComponent(end.toISOString())}`)
      .then((r) => { if (!r.ok) throw new Error('tide provider unavailable'); return r.json(); })
      .then((payload) => {
        const tl = payload?.timeline?.timeline ?? payload?.timeline?.data ?? payload?.timeline;
        const ex = payload?.data?.extremes ?? payload?.data?.data ?? payload?.data?.extremes ?? payload?.data;
        const point = (x: any): TidePoint | null => {
          const t = new Date(x?.time ?? x?.timestamp ?? x?.datetime);
          const h = Number(x?.level ?? x?.height ?? x?.value ?? x?.waterLevel);
          return !Number.isNaN(t.getTime()) && Number.isFinite(h) ? { time: t, height: Number(h.toFixed(2)) } : null;
        };
        const curvePoints = (Array.isArray(tl) ? tl : []).map(point).filter(Boolean) as TidePoint[];
        const extrema = (Array.isArray(ex) ? ex : []).map((x: any) => {
          const p = point(x);
          const label = String(x?.label ?? x?.type ?? x?.event ?? '').toLowerCase();
          const type = x?.high === true || label.includes('high') ? 'high' : x?.low === true || label.includes('low') ? 'low' : null;
          return p && type ? { ...p, type } as TideExtremum : null;
        }).filter(Boolean) as TideExtremum[];
        const distanceKm = Number(payload?.distance);
        const stationName = String(payload?.station?.name ?? payload?.station?.source?.name ?? '').trim();
        const datum = String(payload?.datum ?? '').trim();
        // Conservative product gate: only trust a live prediction when the provider identifies
        // a station, supplies a finite distance/datum, and the station is reasonably close.
        // Otherwise the app stays on the local model rather than presenting an unverified value.
        const liveSourceIsUsable =
          curvePoints.length >= 2 &&
          extrema.length >= 2 &&
          stationName.length > 0 &&
          Number.isFinite(distanceKm) &&
          distanceKm >= 0 &&
          distanceKm <= 50 &&
          datum.length > 0;
        if (!cancelled && liveSourceIsUsable) {
          setLiveTide({
            curvePoints,
            extrema,
            source: {
              source: 'live',
              provider: 'Open Waters / Neaps',
              fetchedAt: payload?.fetchedAt,
              station: stationName,
              distanceKm,
              datum,
              units: payload?.units ?? 'meters',
            },
          });
        }
      }).catch(() => { if (!cancelled) setLiveTide(null); });
    return () => { cancelled = true; };
  }, [selectedLocation.lat, selectedLocation.lon, selectedDate]);

  const tideData = useMemo(() => {
    if (!liveTide) return modelTideData;
    const points = liveTide.curvePoints;
    const now = new Date();
    const selectedDayStart = new Date(selectedDate);
    selectedDayStart.setHours(0, 0, 0, 0);
    const sameCalendarDay = now.toDateString() === selectedDayStart.toDateString();
    const statusTime = sameCalendarDay ? now : selectedDayStart;
    let currentHeight = modelTideData.currentHeight;
    let currentTrend = modelTideData.currentTrend;
    for (let i = 0; i < points.length - 1; i++) {
      if (points[i].time <= statusTime && points[i + 1].time >= statusTime) {
        const span = points[i + 1].time.getTime() - points[i].time.getTime();
        const ratio = span > 0 ? (statusTime.getTime() - points[i].time.getTime()) / span : 0;
        currentHeight = Number((points[i].height + (points[i + 1].height - points[i].height) * ratio).toFixed(2));
        currentTrend = points[i + 1].height >= points[i].height ? 'Rising' : 'Falling';
        break;
      }
    }
    return {
      ...modelTideData,
      curvePoints: points,
      extrema: liveTide.extrema,
      currentHeight,
      currentTrend,
      nextExtremum: liveTide.extrema.find((e) => e.time.getTime() > statusTime.getTime()) ?? null,
    };
  }, [liveTide, modelTideData, selectedDate, nowTick]);
  const tideSource: TideSourceInfo = liveTide?.source ?? { source: 'model', provider: 'Local fallback model' };
  const moonInfo = useMemo(() => getMoonPhaseInfo(selectedDate), [selectedDate]);
  const solunarPeriods = useMemo(() => getSolunarPeriods(selectedDate), [selectedDate]);

  const loadWeatherForLocation = useCallback((lat: number, lon: number) => {
    const cached = getCachedMarineWeather(lat, lon);
    if (cached) setWeather(cached);
    setWeatherLoading(true);
    fetchMarineWeather(lat, lon)
      .then((data) => { setWeather(data); setWeatherLoading(false); })
      .catch((err) => {
        console.warn('Unable to reach live weather service, falling back to cache:', err);
        setWeatherLoading(false);
      });
  }, []);

  // Fetch immediately when the selected location changes.
  useEffect(() => {
    loadWeatherForLocation(selectedLocation.lat, selectedLocation.lon);
  }, [selectedLocation.lat, selectedLocation.lon, loadWeatherForLocation]);

  // Refresh the selected spot's live marine/weather data hourly while the app is open.
  useEffect(() => {
    const timer = window.setInterval(() => {
      if (typeof navigator === 'undefined' || navigator.onLine) {
        loadWeatherForLocation(selectedLocation.lat, selectedLocation.lon);
      }
    }, WEATHER_REFRESH_MS);

    return () => window.clearInterval(timer);
  }, [selectedLocation.lat, selectedLocation.lon, loadWeatherForLocation]);

  useEffect(() => {
    if (typeof window === 'undefined' || !navigator.onLine) return;
    const timer = setTimeout(() => {
      const spotsToWarm = SA_FISHING_LOCATIONS.filter((l) => l.id !== selectedLocation.id).slice(0, 5);
      spotsToWarm.forEach((spot) => { fetchMarineWeather(spot.lat, spot.lon).catch(() => {}); });
    }, 4000);
    return () => clearTimeout(timer);
  }, [selectedLocation.id]);

  const handleAddCatch = (entry: CatchLogEntry) => setCatches((prev) => [entry, ...prev]);

  const handleLogFromAi = (partialEntry: Partial<CatchLogEntry>) => {
    const newEntry: CatchLogEntry = {
      id: `catch-${Date.now()}`,
      speciesName: partialEntry.speciesName || 'Unknown Fish',
      lengthCm: partialEntry.lengthCm,
      weightKg: partialEntry.weightKg,
      location: partialEntry.location || selectedLocation.name,
      baitOrLure: partialEntry.baitOrLure || 'Not specified',
      tideState: tideData.currentTrend,
      timestamp: new Date().toISOString(),
      notes: partialEntry.notes,
      photoUrl: partialEntry.photoUrl,
      isLegal: partialEntry.isLegal,
    };
    handleAddCatch(newEntry);
  };

  const handleDeleteCatch = (id: string) => setCatches((prev) => prev.filter((c) => c.id !== id));

  const handleRestoreCatches = (restored: CatchLogEntry[]) => {
    storageLoadFailedRef.current = false;
    setCatches(restored);
  };

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 flex flex-col font-['Plus_Jakarta_Sans',sans-serif]">
      <Header activeTab={activeTab} setActiveTab={setActiveTab} selectedLocation={selectedLocation} setSelectedLocation={setSelectedLocation} selectedDate={selectedDate} setSelectedDate={setSelectedDate} currentTideHeight={tideData.currentHeight} currentTideTrend={tideData.currentTrend} moonInfo={moonInfo} />

      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-6 space-y-5">
        <OfflineIndicator isWeatherCached={weather?.isOfflineSnapshot} weatherCachedAt={weather?.cachedAt} onRefreshWeather={() => loadWeatherForLocation(selectedLocation.lat, selectedLocation.lon)} />

        {activeTab === 'tides' && (
          <div className="space-y-6 animate-in fade-in duration-200">
            <TideChart location={selectedLocation} selectedDate={selectedDate} curvePoints={tideData.curvePoints} extrema={tideData.extrema} currentHeight={tideData.currentHeight} currentTrend={tideData.currentTrend} nextExtremum={tideData.nextExtremum} moonInfo={moonInfo} tideSource={tideSource} solunarPeriods={solunarPeriods} sunrise={weather?.sunrise} sunset={weather?.sunset} />
            <WeatherWidget weather={weather} locationName={selectedLocation.name} />
            <FishingPlanner location={selectedLocation} selectedDate={selectedDate} extrema={tideData.extrema} solunarPeriods={solunarPeriods} moonInfo={moonInfo} weather={weather} catches={catches} />
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              <a href="https://www.fishing.dffe.gov.za/" target="_blank" rel="noreferrer" className="bg-slate-900/60 border border-cyan-500/20 hover:border-cyan-500/50 p-4 rounded-xl cursor-pointer transition flex items-center justify-between group">
                <div><span className="text-xs uppercase font-bold text-cyan-400 block tracking-wider">Permit & Licence</span><h4 className="text-sm font-bold text-white group-hover:text-cyan-300 transition">Fishing Licence / Permit</h4><p className="text-xs text-slate-400 mt-0.5">Apply or renew online through the official DFFE e-Fishing portal</p></div>
                <span className="text-xs text-cyan-400 font-semibold group-hover:translate-x-1 transition">Open Official Portal ↗</span>
              </a>
              <div onClick={() => setActiveTab('species')} className="bg-slate-900/60 border border-slate-800 hover:border-blue-500/50 p-4 rounded-xl cursor-pointer transition flex items-center justify-between group">
                <div><span className="text-xs uppercase font-bold text-blue-400 block tracking-wider">Species Catalog</span><h4 className="text-sm font-bold text-white group-hover:text-blue-300 transition">Explore {selectedLocation.name} Target Fish</h4><p className="text-xs text-slate-400 mt-0.5">{selectedLocation.keySpecies.join(' • ')}</p></div>
                <span className="text-xs text-blue-400 font-semibold group-hover:translate-x-1 transition">View Guide →</span>
              </div>
              <div onClick={() => setActiveTab('ai-identify')} className="bg-slate-900/60 border border-slate-800 hover:border-amber-500/50 p-4 rounded-xl cursor-pointer transition flex items-center justify-between group">
                <div><span className="text-xs uppercase font-bold text-amber-400 block tracking-wider">Catch Analyzer</span><h4 className="text-sm font-bold text-white group-hover:text-amber-300 transition">Identify a Fish or View Species Reference</h4><p className="text-xs text-slate-400 mt-0.5">Snap a photo to assist with species identification; verify current DFFE rules separately</p></div>
                <span className="text-xs text-amber-400 font-semibold group-hover:translate-x-1 transition">Launch AI →</span>
              </div>
            </div>
          </div>
        )}

        {activeTab === 'species' && <div className="animate-in fade-in duration-200"><SpeciesGuide /></div>}

        {activeTab === 'ai-identify' && <div className="animate-in fade-in duration-200"><AiSpeciesIdentifier onLogCatch={handleLogFromAi} defaultLocationName={selectedLocation.name} /></div>}

        {activeTab === 'logbook' && (
          <div className="animate-in fade-in duration-200">
            <CatchInsights entries={catches} />
            <FishingIntelligence entries={catches} />
            <CatchLogbook entries={catches} onAddEntry={handleAddCatch} onDeleteEntry={handleDeleteCatch} onRestoreEntries={handleRestoreCatches} saveError={catchSaveError} loadError={storageLoadFailedRef.current} defaultLocation={selectedLocation.name} defaultTideState={tideData.currentTrend} />
          </div>
        )}

        {activeTab === 'regulations' && <div className="animate-in fade-in duration-200"><RegulationsView /></div>}

        {activeTab === 'pilot' && <PilotRegistration />}
      </main>

      <footer className="border-t border-slate-800 bg-slate-950 text-slate-500 text-xs py-5 mt-8">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 flex flex-col sm:flex-row items-center justify-between gap-3 text-center sm:text-left">
          <div><p className="font-medium text-slate-400">TideCast South Africa • Offline-Ready Marine Angling Tool</p><p className="text-[11px] text-slate-500 mt-0.5">{tideSource.source === 'live' ? 'Tide prediction is fetched from the Open Waters / Neaps provider; it is not an official hydrographic tide table.' : 'Tide curve is a relative local model, not an official hydrographic tide table.'} Marine weather is live when available and cached locally for offline use.</p></div>
          <div className="flex items-center gap-4 text-slate-400"><button onClick={() => setActiveTab('regulations')} className="hover:text-cyan-400 transition cursor-pointer">Bait Limits</button><button onClick={() => setActiveTab('species')} className="hover:text-cyan-400 transition cursor-pointer">Species List</button><button onClick={() => setActiveTab('logbook')} className="hover:text-cyan-400 transition cursor-pointer">Catch Diary</button></div>
        </div>
      </footer>
    </div>
  );
}
