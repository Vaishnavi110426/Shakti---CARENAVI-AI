import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router';
import { ArrowLeft, MapPin, Phone, Shield, AlertTriangle, ExternalLink } from 'lucide-react';

const TRIAGE_API_BASE =
  import.meta.env.VITE_TRIAGE_API_BASE_URL ||
  import.meta.env.VITE_API_BASE_URL ||
  'http://127.0.0.1:5000';

type Hospital = {
  id?: string | number | null;
  name: string;
  address: string | null;
  contact: string | null;
  distanceKm: number | null;
  mapsUrl: string | null;
};

export function EmergencyPage() {
  const navigate = useNavigate();
  const [hospitals, setHospitals] = useState<Hospital[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const getLiveCoordinates = async (): Promise<{ lat: number; lng: number } | null> => {
    if (!navigator.geolocation) return null;
    return new Promise((resolve) => {
      navigator.geolocation.getCurrentPosition(
        (pos) => resolve({ lat: pos.coords.latitude, lng: pos.coords.longitude }),
        () => resolve(null),
        { enableHighAccuracy: true, timeout: 12000, maximumAge: 0 }
      );
    });
  };

  const fetchHospitals = async (lat: number, lng: number) => {
    setLoading(true);
    setError('');
    try {
      const res = await fetch(
        `${TRIAGE_API_BASE}/api/hospitals/nearby?lat=${encodeURIComponent(lat)}&long=${encodeURIComponent(
          lng
        )}&limit=8`
      );
      const data = await res.json();
      if (!res.ok || data?.ok === false) {
        throw new Error(data?.error || 'Failed to fetch hospitals');
      }
      const list: Hospital[] = (data?.hospitals ?? []).map((h: any) => ({
        id: h?.id ?? null,
        name: String(h?.name ?? 'Hospital'),
        address: h?.address ?? null,
        contact: h?.contact ?? h?.emergencyContact ?? null,
        distanceKm: Number.isFinite(h?.distance_km) ? Number(h.distance_km) : null,
        mapsUrl:
          h?.google_map_link ??
          (h?.latitude && h?.longitude
            ? `https://www.google.com/maps?q=${h.latitude},${h.longitude}`
            : null),
      }));
      setHospitals(list);
    } catch (e: any) {
      setError(e?.message || 'Unable to load hospitals');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    (async () => {
      const coords = await getLiveCoordinates();
      if (!coords) {
        setError('Location access is required to suggest nearest hospitals. Enable location and retry.');
        return;
      }
      await fetchHospitals(coords.lat, coords.lng);
    })();
  }, []);

  return (
    <div className="min-h-screen bg-gradient-to-br from-red-50 to-rose-50">
      <header className="bg-white border-b border-gray-200 shadow-sm">
        <div className="max-w-6xl mx-auto px-6 py-4 flex items-center gap-3">
          <button
            onClick={() => navigate(-1)}
            className="p-2 hover:bg-gray-100 rounded-xl transition-colors"
          >
            <ArrowLeft className="w-6 h-6 text-gray-600" />
          </button>
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-red-500 to-rose-500 flex items-center justify-center">
              <Shield className="w-6 h-6 text-white" />
            </div>
            <h1 className="text-2xl font-bold text-gray-900">Emergency Contacts</h1>
          </div>
        </div>
      </header>

      <main className="max-w-6xl mx-auto px-6 py-10 space-y-6">
        <p className="text-gray-700 text-lg">
          Nearest emergency facilities with 24/7 response numbers.
        </p>

        {loading && <p className="text-gray-700">Finding nearby hospitals...</p>}

        {error && (
          <div className="flex items-start gap-2 text-red-600 bg-red-50 border border-red-200 rounded-xl p-4">
            <AlertTriangle className="w-5 h-5 flex-shrink-0 mt-0.5" />
            <p className="text-sm">{error}</p>
          </div>
        )}

        {!loading && !error && hospitals.length === 0 && (
          <p className="text-gray-600 text-sm">No hospitals found near your location.</p>
        )}

        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {hospitals.map((h) => (
            <div
              key={h.id ?? h.name}
              className="bg-white rounded-2xl shadow-lg p-6 border border-red-100"
            >
              <div className="flex items-start justify-between mb-3">
                <div>
                  <h3 className="text-xl font-bold text-gray-900">{h.name}</h3>
                  <p className="text-sm text-gray-600 flex items-center gap-1">
                    <MapPin className="w-4 h-4 text-red-500" />
                    {h.address || 'Address unavailable'}
                    {h.distanceKm !== null && ` • ${h.distanceKm.toFixed(2)} km`}
                  </p>
                </div>
                {h.mapsUrl && (
                  <a
                    href={h.mapsUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="text-sm text-blue-600 hover:underline flex items-center gap-1"
                  >
                    <ExternalLink className="w-4 h-4" /> Map
                  </a>
                )}
              </div>
              <div className="mt-4 flex items-center gap-2 text-red-600 font-semibold">
                <Phone className="w-5 h-5" />
                {h.contact ? (
                  <a href={`tel:${String(h.contact).replace(/[^0-9+]/g, '')}`} className="hover:underline">
                    {h.contact}
                  </a>
                ) : (
                  <span className="text-gray-500 font-normal">Contact unavailable</span>
                )}
              </div>
            </div>
          ))}
        </div>
      </main>
    </div>
  );
}
