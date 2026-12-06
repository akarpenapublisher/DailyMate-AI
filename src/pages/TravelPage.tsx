import {
  AdvancedMarker,
  APIProvider,
  Map as GoogleMap,
  Pin,
  useMap,
  useMapsLibrary,
} from '@vis.gl/react-google-maps';
import { Clock, MapPin, Navigation, Search } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useDailyMate } from '../context/DailyMateContext';
import { formatTanggalID } from '../utils/formatters';
import { calculateDepartureTime } from '../utils/scheduling';

interface LatLngLiteral {
  lat: number;
  lng: number;
}

interface PlacePredictionLike {
  placeId?: string;
  text: { text: string };
  toPlace: () => {
    fetchFields: (opts: { fields: string[] }) => Promise<void>;
    displayName?: string;
    formattedAddress?: string;
    location?: { lat: () => number; lng: () => number };
  };
}

interface AutocompleteSuggestionLike {
  placePrediction?: PlacePredictionLike;
}

interface PolylineLike {
  setOptions: (opts: { strokeColor: string; strokeWeight: number }) => void;
  setMap: (map: unknown) => void;
}

interface ComputedRouteLike {
  distanceMeters?: number;
  durationMillis?: number;
  viewport?: unknown;
  createPolylines: () => PolylineLike[];
}

const JAKARTA_CENTER: LatLngLiteral = { lat: -6.2088, lng: 106.8456 };

interface RouteSummary {
  distanceMeters: number;
  durationMillis: number;
}

function usePlaceAutocomplete(inputString: string) {
  const placesLib = useMapsLibrary('places');
  const sessionTokenRef = useRef<unknown>(null);
  const lastKeyRef = useRef<string | null>(null);
  const [suggestions, setSuggestions] = useState<AutocompleteSuggestionLike[]>([]);
  const [error, setError] = useState<string | null>(null);

  const trimmed = inputString.trim();

  useEffect(() => {
    if (!placesLib) return;
    if (!trimmed) {
      lastKeyRef.current = null;
      setSuggestions([]);
      setError(null);
      return;
    }
    if (lastKeyRef.current === trimmed) return;

    let cancelled = false;
    const timer = window.setTimeout(() => {
      if (cancelled) return;
      lastKeyRef.current = trimmed;
      const { AutocompleteSessionToken, AutocompleteSuggestion } = placesLib as unknown as {
        AutocompleteSessionToken: new () => unknown;
        AutocompleteSuggestion: {
          fetchAutocompleteSuggestions: (req: Record<string, unknown>) => Promise<{
            suggestions?: AutocompleteSuggestionLike[];
          }>;
        };
      };
      if (!sessionTokenRef.current) {
        sessionTokenRef.current = new AutocompleteSessionToken();
      }
      AutocompleteSuggestion.fetchAutocompleteSuggestions({
        input: trimmed,
        language: 'id',
        region: 'ID',
        sessionToken: sessionTokenRef.current,
      })
        .then((res) => {
          if (cancelled) return;
          setSuggestions(res.suggestions || []);
          setError(null);
        })
        .catch((err: unknown) => {
          if (cancelled) return;
          const msg = err instanceof Error ? err.message : String(err);
          if (msg.includes('OVER_QUERY_LIMIT') || msg.includes('RESOURCE_EXHAUSTED') || msg.includes('429')) {
            window.dispatchEvent(new CustomEvent('gmp-quota-exceeded', { detail: { message: msg } }));
          }
          setError('Gagal memuat saran lokasi. Gunakan input manual.');
          setSuggestions([]);
        });
    }, 300);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [placesLib, trimmed]);

  const resetSession = useCallback(() => {
    sessionTokenRef.current = null;
    lastKeyRef.current = null;
    setSuggestions([]);
  }, []);

  return { placesLib, suggestions, error, resetSession };
}

function RouteDisplay({
  origin,
  destination,
  travelMode,
  onRouteComputed,
}: {
  origin: string;
  destination: string;
  travelMode: 'DRIVING' | 'TRANSIT' | 'WALKING';
  onRouteComputed: (summary: RouteSummary | null, errorMsg?: string) => void;
}) {
  const map = useMap();
  const routesLib = useMapsLibrary('routes');
  const polylinesRef = useRef<PolylineLike[]>([]);
  const lastFetchedRef = useRef<string | null>(null);
  const onRouteComputedRef = useRef(onRouteComputed);

  useEffect(() => {
    onRouteComputedRef.current = onRouteComputed;
  });

  useEffect(() => {
    if (!origin.trim() || !destination.trim() || !routesLib || !map) {
      polylinesRef.current.forEach((p) => p.setMap(null));
      polylinesRef.current = [];
      return;
    }

    const requestKey = `${origin.trim()}->${destination.trim()}:${travelMode}`;
    if (lastFetchedRef.current === requestKey) return;

    let cancelled = false;
    polylinesRef.current.forEach((p) => p.setMap(null));
    polylinesRef.current = [];
    lastFetchedRef.current = requestKey;

    const typedRoutesLib = routesLib as unknown as {
      Route: {
        computeRoutes: (req: Record<string, unknown>) => Promise<{ routes?: ComputedRouteLike[] }>;
      };
    };

    typedRoutesLib.Route.computeRoutes({
      origin,
      destination,
      travelMode,
      fields: ['path', 'distanceMeters', 'durationMillis', 'viewport'],
    })
      .then(({ routes }) => {
        if (cancelled) return;
        if (!routes || routes.length === 0) {
          onRouteComputedRef.current(null, 'Rute tidak ditemukan untuk alamat tersebut.');
          return;
        }
        const primary = routes[0];
        const lines = primary.createPolylines();
        lines.forEach((line) => {
          line.setOptions({ strokeColor: '#2563eb', strokeWeight: 5 });
          line.setMap(map);
        });
        polylinesRef.current = lines;
        if (primary.viewport && typeof (map as unknown as { fitBounds?: (b: unknown) => void }).fitBounds === 'function') {
          (map as unknown as { fitBounds: (b: unknown) => void }).fitBounds(primary.viewport);
        }
        onRouteComputedRef.current({
          distanceMeters: primary.distanceMeters ?? 0,
          durationMillis: primary.durationMillis ?? 0,
        });
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        const msg = err instanceof Error ? err.message : String(err);
        if (msg.includes('OVER_QUERY_LIMIT') || msg.includes('RESOURCE_EXHAUSTED') || msg.includes('429')) {
          window.dispatchEvent(new CustomEvent('gmp-quota-exceeded', { detail: { message: msg } }));
        }
        onRouteComputedRef.current(null, 'Gagal menghitung rute otomatis. Gunakan estimasi manual.');
      });

    return () => {
      cancelled = true;
    };
  }, [routesLib, map, origin, destination, travelMode]);

  useEffect(() => {
    return () => {
      polylinesRef.current.forEach((p) => p.setMap(null));
      polylinesRef.current = [];
    };
  }, []);

  return null;
}

function TravelMapInner({
  origin,
  destination,
  travelMode,
  selectedCoords,
  onSelectPlace,
  onRouteComputed,
}: {
  origin: string;
  destination: string;
  travelMode: 'DRIVING' | 'TRANSIT' | 'WALKING';
  selectedCoords: LatLngLiteral | null;
  onSelectPlace: (address: string, coords: LatLngLiteral | null) => void;
  onRouteComputed: (summary: RouteSummary | null, errorMsg?: string) => void;
}) {
  const [searchQuery, setSearchQuery] = useState('');
  const { placesLib, suggestions, error, resetSession } = usePlaceAutocomplete(searchQuery);

  const handlePick = async (suggestion: AutocompleteSuggestionLike) => {
    if (!placesLib || !suggestion.placePrediction) return;
    const place = suggestion.placePrediction.toPlace();
    try {
      await place.fetchFields({
        fields: ['displayName', 'formattedAddress', 'location'],
      });
      const label = place.formattedAddress || place.displayName || suggestion.placePrediction.text.text;
      const loc = place.location
        ? { lat: place.location.lat(), lng: place.location.lng() }
        : null;
      onSelectPlace(label, loc);
      setSearchQuery('');
      resetSession();
    } catch {
      onSelectPlace(suggestion.placePrediction.text.text, null);
      resetSession();
    }
  };

  return (
    <div className="space-y-4">
      <div className="relative">
        <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-2.5" />
        <input
          type="text"
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          placeholder="Cari tujuan via Google Places Autocomplete (mis. Menara Astra, SCBD, RS Pondok Indah)..."
          className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 pl-10 pr-4 py-2 text-sm"
        />
        {error && <p className="text-xs text-amber-600 mt-1">{error}</p>}
        {suggestions.length > 0 && (
          <ul className="absolute z-20 mt-1 w-full rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 shadow-lg divide-y divide-slate-100 dark:divide-slate-800 max-h-56 overflow-y-auto">
            {suggestions.map((s) => {
              const pred = s.placePrediction;
              if (!pred) return null;
              return (
                <li key={pred.placeId || pred.text.text}>
                  <button
                    type="button"
                    onClick={() => void handlePick(s)}
                    className="w-full text-left px-3.5 py-2 text-xs hover:bg-blue-50 dark:hover:bg-blue-950/40"
                  >
                    {pred.text.text}
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </div>

      <div className="h-80 sm:h-96 w-full rounded-2xl overflow-hidden border border-slate-200 dark:border-slate-800">
        <GoogleMap
          mapId="DEMO_MAP_ID"
          defaultCenter={selectedCoords || JAKARTA_CENTER}
          defaultZoom={12}
          gestureHandling="greedy"
          fullscreenControl={false}
          internalUsageAttributionIds={['gmp_mcp_codeassist_v1_aistudio']}
        >
          {selectedCoords && (
            <AdvancedMarker position={selectedCoords} title={destination}>
              <Pin background="#2563eb" borderColor="#1d4ed8" glyphColor="#ffffff" />
            </AdvancedMarker>
          )}
          <RouteDisplay
            origin={origin}
            destination={destination}
            travelMode={travelMode}
            onRouteComputed={onRouteComputed}
          />
        </GoogleMap>
      </div>
    </div>
  );
}

export function TravelPage() {
  const { agendas } = useDailyMate();
  const mapsKey = import.meta.env.VITE_GOOGLE_MAPS_API_KEY as string | undefined;

  const agendasWithLocation = agendas.filter((a) => Boolean(a.location) && a.status !== 'Cancelled');
  const [origin, setOrigin] = useState('Kemang, Jakarta Selatan');
  const [destination, setDestination] = useState(
    agendasWithLocation[0]?.location || 'Menara Astra, Jakarta'
  );
  const [eventStartTime, setEventStartTime] = useState(agendasWithLocation[0]?.startTime || '09:00');
  const [bufferMin, setBufferMin] = useState(15);
  const [travelMode, setTravelMode] = useState<'DRIVING' | 'TRANSIT' | 'WALKING'>('DRIVING');
  const [activeOrigin, setActiveOrigin] = useState('Kemang, Jakarta Selatan');
  const [activeDestination, setActiveDestination] = useState(
    agendasWithLocation[0]?.location || 'Menara Astra, Jakarta'
  );
  const [selectedCoords, setSelectedCoords] = useState<LatLngLiteral | null>(
    agendasWithLocation[0]?.locationLat && agendasWithLocation[0]?.locationLng
      ? { lat: agendasWithLocation[0].locationLat, lng: agendasWithLocation[0].locationLng }
      : { lat: -6.2073, lng: 106.8229 }
  );
  const [routeSummary, setRouteSummary] = useState<RouteSummary | null>(null);
  const [routeError, setRouteError] = useState<string | null>(null);
  const [manualMinutes, setManualMinutes] = useState(35);

  const estimatedMinutes = routeSummary
    ? Math.max(1, Math.round(routeSummary.durationMillis / 60000))
    : manualMinutes;
  const recommendedDeparture = calculateDepartureTime(eventStartTime, estimatedMinutes, bufferMin);

  const handleRouteComputed = useCallback((summary: RouteSummary | null, err?: string) => {
    setRouteSummary(summary);
    setRouteError(err || null);
  }, []);

  return (
    <div className="space-y-5">
      {/* Route Input & Departure Calculator */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-2">
              <Navigation className="w-4 h-4 text-blue-600" />
              Travel & Location — Estimasi Keberangkatan
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Terintegrasi dengan Google Maps Platform (Routes & Places) dan jadwal agenda Anda.
            </p>
          </div>
          {agendasWithLocation.length > 0 && (
            <select
              onChange={(e) => {
                const ag = agendasWithLocation.find((a) => a.id === e.target.value);
                if (!ag) return;
                setDestination(ag.location || '');
                setActiveDestination(ag.location || '');
                setEventStartTime(ag.startTime);
                if (ag.locationLat && ag.locationLng) {
                  setSelectedCoords({ lat: ag.locationLat, lng: ag.locationLng });
                }
              }}
              className="rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-1.5 text-xs"
            >
              {agendasWithLocation.map((a) => (
                <option key={a.id} value={a.id}>
                  Agenda: {a.title} ({formatTanggalID(a.startDate)} {a.startTime})
                </option>
              ))}
            </select>
          )}
        </div>

        <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
          <input
            type="text"
            value={origin}
            onChange={(e) => setOrigin(e.target.value)}
            placeholder="Titik berangkat"
            className="rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3.5 py-2 text-sm"
          />
          <input
            type="text"
            value={destination}
            onChange={(e) => setDestination(e.target.value)}
            placeholder="Tujuan acara"
            className="rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3.5 py-2 text-sm"
          />
          <div className="grid grid-cols-2 gap-2">
            <input
              type="time"
              value={eventStartTime}
              onChange={(e) => setEventStartTime(e.target.value)}
              title="Jam mulai agenda"
              className="rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-2.5 py-2 text-sm font-mono"
            />
            <select
              value={travelMode}
              onChange={(e) => setTravelMode(e.target.value as 'DRIVING' | 'TRANSIT' | 'WALKING')}
              className="rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-2 py-2 text-xs"
            >
              <option value="DRIVING">Mobil</option>
              <option value="TRANSIT">Transportasi Umum</option>
              <option value="WALKING">Jalan Kaki</option>
            </select>
          </div>
          <button
            type="button"
            onClick={() => {
              setActiveOrigin(origin);
              setActiveDestination(destination);
            }}
            className="px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-medium"
          >
            Hitung Rute & Waktu Berangkat
          </button>
        </div>

        {/* Summary Strip */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-1">
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-3">
            <p className="text-xs text-slate-500 flex items-center gap-1.5">
              <Clock className="w-3.5 h-3.5 text-blue-600" /> Rekomendasi Berangkat
            </p>
            <p className="text-lg font-display font-bold font-mono text-blue-600 dark:text-blue-400 mt-0.5">
              {recommendedDeparture} WIB
            </p>
          </div>
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-3">
            <p className="text-xs text-slate-500 flex items-center gap-1.5">
              <MapPin className="w-3.5 h-3.5 text-slate-500" /> Estimasi Durasi & Jarak
            </p>
            <p className="text-lg font-display font-bold font-mono text-slate-900 dark:text-slate-100 mt-0.5">
              {estimatedMinutes} menit
              {routeSummary ? ` · ${(routeSummary.distanceMeters / 1000).toFixed(1)} km` : ' (Manual)'}
            </p>
          </div>
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-3 flex items-center justify-between gap-2">
            <div>
              <p className="text-xs text-slate-500">Buffer Keamanan</p>
              <p className="text-sm font-mono font-semibold">{bufferMin} menit</p>
            </div>
            <input
              type="number"
              min={0}
              max={90}
              value={bufferMin}
              onChange={(e) => setBufferMin(Number(e.target.value) || 0)}
              className="w-16 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-2 py-1 text-xs font-mono"
            />
          </div>
        </div>
        {routeError && (
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-amber-700 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/30 rounded-xl p-3">
            <span>{routeError}</span>
            <label className="flex items-center gap-2 font-mono">
              Estimasi Manual (menit):
              <input
                type="number"
                min={1}
                value={manualMinutes}
                onChange={(e) => setManualMinutes(Number(e.target.value) || 15)}
                className="w-16 rounded border border-amber-300 px-2 py-1 bg-white dark:bg-slate-900"
              />
            </label>
          </div>
        )}
      </div>

      {/* Google Map Container or Manual Fallback */}
      {mapsKey ? (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4">
          <APIProvider apiKey={mapsKey} libraries={['marker']} language="id" region="ID">
            <TravelMapInner
              origin={activeOrigin}
              destination={activeDestination}
              travelMode={travelMode}
              selectedCoords={selectedCoords}
              onSelectPlace={(addr, coords) => {
                setDestination(addr);
                setActiveDestination(addr);
                if (coords) setSelectedCoords(coords);
              }}
              onRouteComputed={handleRouteComputed}
            />
          </APIProvider>
        </div>
      ) : (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 text-center space-y-2">
          <p className="text-sm font-semibold">Google Maps API Key belum tersedia</p>
          <p className="text-xs text-slate-500">
            Menampilkan mode estimasi perjalanan manual. Aktifkan VITE_GOOGLE_MAPS_API_KEY untuk peta interaktif.
          </p>
        </div>
      )}
    </div>
  );
}
