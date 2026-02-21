import { useState } from 'react';
import { useNavigate } from 'react-router';
import {
  Activity,
  ArrowLeft,
  AlertCircle,
  Stethoscope,
  CheckCircle2,
  AlertTriangle,
  MapPin,
  Star,
  UserRound,
  Phone,
  ExternalLink,
} from 'lucide-react';

const TRIAGE_API_BASE =
  import.meta.env.VITE_TRIAGE_API_BASE_URL ||
  import.meta.env.VITE_API_BASE_URL ||
  'http://127.0.0.1:5000';

type Doctor = {
  name: string;
  specialization: string;
  experience: string;
};

type Hospital = {
  name: string;
  distance: string;
  rating: number;
  doctors: Doctor[];
  phone?: string | null;
  address?: string | null;
  mapsUrl?: string | null;
  placeId?: string | null;
};

type Analysis = {
  condition: string;
  riskLevel: 'Low' | 'Medium' | 'High';
  confidence: string;
  specialization: string;
  nearbyHospitals: Hospital[];
  hospitalChecklist: string[];
};

const DEFAULT_CHECKLIST = [
  'Carry a valid photo ID',
  'Carry previous prescriptions and reports',
  'Carry current medicines list',
  'Carry insurance card or payment method',
  'Keep emergency contact details ready',
];

const RISK_DOT_CLASS: Record<Analysis['riskLevel'], string> = {
  Low: 'bg-green-500',
  Medium: 'bg-yellow-500',
  High: 'bg-red-500',
};

function toPercent(value: unknown): string {
  if (typeof value === 'number' && Number.isFinite(value)) {
    const pct = value <= 1 ? value * 100 : value;
    return `${Math.max(0, Math.min(100, Math.round(pct)))}%`;
  }
  if (typeof value === 'string' && value.trim()) {
    return value.includes('%') ? value : `${value}%`;
  }
  return 'N/A';
}

function normalizeRiskLevel(rawUrgency: any): Analysis['riskLevel'] {
  const text = String(
    rawUrgency?.level ?? rawUrgency?.urgency ?? rawUrgency?.label ?? rawUrgency?.risk ?? 'Medium'
  ).toLowerCase();

  if (text.includes('high') || text.includes('emergency') || text.includes('critical')) {
    return 'High';
  }
  if (text.includes('low')) {
    return 'Low';
  }
  return 'Medium';
}

function normalizeHospitals(result: any): Hospital[] {
  const hospitalNameAllowKeywords = ['hospital', 'medical', 'health', 'clinic', 'nursing', 'care'];
  const hospitalNameDenyKeywords = [
    'industries',
    'industry',
    'limited',
    'ltd',
    'pvt',
    'factory',
    'corporation',
    'motors',
  ];

  const isHospitalLikeName = (name: unknown) => {
    const text = String(name ?? '').toLowerCase();
    if (!text.trim()) return false;
    const denied = hospitalNameDenyKeywords.some((k) => text.includes(k));
    if (denied) return false;
    return hospitalNameAllowKeywords.some((k) => text.includes(k));
  };

  const source = Array.isArray(result?.nearby_hospitals)
    ? result.nearby_hospitals
    : Array.isArray(result?.hospitals)
      ? result.hospitals
      : [];

  if (source.length === 0) {
    return [];
  }

  const filtered = source
    .map((h: any) => {
      const mapsUrl =
        h?.maps_url ??
        h?.mapsUrl ??
        (h?.place_id ? `https://www.google.com/maps/place/?q=place_id:${h.place_id}` : null);

      return {
        name: String(h?.name ?? 'Hospital'),
        distance: String(h?.distance ?? 'N/A'),
        rating: Number(h?.rating ?? 0),
        doctors: Array.isArray(h?.doctors)
          ? h.doctors.map((d: any) => ({
              name: String(d?.name ?? 'Doctor'),
              specialization: String(d?.specialization ?? d?.department ?? 'General'),
              experience: String(d?.experience ?? 'N/A'),
            }))
          : [],
        phone: h?.phone ? String(h.phone) : null,
        address: h?.address ? String(h.address) : null,
        mapsUrl: mapsUrl ? String(mapsUrl) : null,
        placeId: h?.place_id ? String(h.place_id) : null,
      };
    })
    .filter((hospital) => isHospitalLikeName(hospital.name));

  return filtered;
}

function normalizeChecklist(items: any): string[] {
  if (!Array.isArray(items)) {
    return DEFAULT_CHECKLIST;
  }

  const normalized = items
    .map((item) => {
      if (typeof item === 'string') return item;
      if (item && typeof item === 'object') {
        return String(item.item ?? item.name ?? item.check ?? '');
      }
      return '';
    })
    .filter((v) => v.length > 0);

  return normalized.length > 0 ? normalized : DEFAULT_CHECKLIST;
}

function buildCondition(result: any): string {
  const detected = Array.isArray(result?.symptoms_detected) ? result.symptoms_detected : [];
  if (detected.length > 0) {
    return `Symptoms detected: ${detected.slice(0, 4).join(', ')}`;
  }

  const department = result?.department_prediction?.department;
  if (department) {
    return `Preliminary routing suggests ${department}.`;
  }

  return 'Preliminary assessment generated from provided symptoms.';
}

export function SymptomsPage() {
  const navigate = useNavigate();
  const [symptoms, setSymptoms] = useState('');
  const [loading, setLoading] = useState(false);
  const [analysis, setAnalysis] = useState<Analysis | null>(null);
  const [analysisError, setAnalysisError] = useState('');

  const getLiveCoordinates = async (): Promise<{ lat: number; lng: number; accuracy: number } | null> => {
    if (!navigator.geolocation) {
      return null;
    }

    return new Promise((resolve) => {
      navigator.geolocation.getCurrentPosition(
        (position) => {
          resolve({
            lat: position.coords.latitude,
            lng: position.coords.longitude,
            accuracy: position.coords.accuracy,
          });
        },
        () => resolve(null),
        {
          enableHighAccuracy: true,
          timeout: 12000,
          maximumAge: 0,
        }
      );
    });
  };

  const handleAnalyze = async () => {
    if (!symptoms.trim()) return;

    setLoading(true);
    setAnalysisError('');
    setAnalysis(null);

    try {
      const coords = await getLiveCoordinates();
      if (!coords) {
        throw new Error(
          'Live location access is required to suggest nearest hospitals. Allow location and try again.'
        );
      }
      if (!Number.isFinite(coords.accuracy) || coords.accuracy > 3000) {
        throw new Error(
          `Location accuracy is too low (${Math.round(coords.accuracy || 0)} m). Move to open sky / enable precise location and try again.`
        );
      }
      const payload: Record<string, unknown> = { text: symptoms.trim() };
      payload.user_lat = coords.lat;
      payload.user_lng = coords.lng;

      const response = await fetch(`${TRIAGE_API_BASE}/api/triage`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });

      const raw = await response.text();
      let data: any = {};
      try {
        data = raw ? JSON.parse(raw) : {};
      } catch {
        throw new Error(
          `Triage API returned non-JSON (HTTP ${response.status}). Check Triage backend on ${TRIAGE_API_BASE}.`
        );
      }

      if (!response.ok || data?.error) {
        throw new Error(data?.error || 'Failed to analyze symptoms');
      }

      const result = data?.result ?? {};
      const departmentPrediction = result?.department_prediction ?? {};
      const urgency = result?.urgency ?? {};

      setAnalysis({
        condition: buildCondition(result),
        riskLevel: normalizeRiskLevel(urgency),
        confidence: toPercent(departmentPrediction?.confidence),
        specialization: String(departmentPrediction?.department ?? 'General Medicine'),
        nearbyHospitals: normalizeHospitals(result),
        hospitalChecklist: normalizeChecklist(result?.department_checklist),
      });
    } catch (err: any) {
      setAnalysisError(err?.message || 'Unable to analyze symptoms right now');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-gray-50 to-purple-50">
      <header className="bg-white border-b border-gray-200 shadow-sm">
        <div className="max-w-7xl mx-auto px-8 py-4 flex items-center gap-3">
          <button
            onClick={() => navigate('/dashboard')}
            className="p-2 hover:bg-gray-100 rounded-xl transition-colors"
          >
            <ArrowLeft className="w-6 h-6 text-gray-600" />
          </button>
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-purple-600 to-blue-600 flex items-center justify-center">
              <Activity className="w-6 h-6 text-white" />
            </div>
            <h1 className="text-2xl font-bold text-gray-900">CARENAVI AI</h1>
          </div>
        </div>
      </header>

      <main className="max-w-4xl mx-auto px-8 py-12">
        <div className="mb-12">
          <h2 className="text-4xl font-bold text-gray-900 mb-3">AI Symptom Analyzer</h2>
          <p className="text-lg text-gray-600">
            Describe your symptoms and get AI-powered preliminary health assessment
          </p>
        </div>

        <div className="bg-white rounded-2xl shadow-xl p-8 mb-8">
          <textarea
            value={symptoms}
            onChange={(e) => setSymptoms(e.target.value)}
            placeholder="Type your symptoms here...&#10;&#10;Example: I have been experiencing headache, fever around 101 F, sore throat, and body aches for the past 2 days. I also feel very tired and have a runny nose."
            className="w-full h-48 px-6 py-4 border-2 border-purple-200 rounded-2xl focus:outline-none focus:ring-2 focus:ring-purple-500 focus:border-transparent resize-none text-lg"
          />

          <button
            onClick={handleAnalyze}
            disabled={!symptoms.trim() || loading}
            className="mt-6 w-full py-4 px-6 bg-gradient-to-r from-green-500 to-emerald-500 text-white rounded-2xl font-medium hover:from-green-600 hover:to-emerald-600 transition-all shadow-lg hover:shadow-xl transform hover:-translate-y-0.5 disabled:opacity-50 disabled:cursor-not-allowed disabled:transform-none"
          >
            {loading ? (
              <span className="flex items-center justify-center gap-2">
                <div className="w-5 h-5 border-2 border-white border-t-transparent rounded-full animate-spin" />
                Analyzing...
              </span>
            ) : (
              'Analyze Symptoms'
            )}
          </button>

          {analysisError && <p className="mt-4 text-red-600 text-sm">{analysisError}</p>}
        </div>

        {loading && (
          <div className="bg-gradient-to-br from-purple-100 to-blue-100 rounded-2xl p-12 text-center">
            <div className="w-16 h-16 border-4 border-purple-600 border-t-transparent rounded-full animate-spin mx-auto mb-4" />
            <p className="text-lg font-medium text-purple-900">AI is analyzing your symptoms...</p>
          </div>
        )}

        {analysis && !loading && (
          <div className="space-y-6 animate-in fade-in duration-500">
            <div className="bg-gradient-to-br from-white to-purple-50 rounded-2xl shadow-xl p-8 border-2 border-purple-200">
              <div className="flex items-start gap-4 mb-6">
                <div className="w-14 h-14 rounded-2xl bg-gradient-to-br from-purple-600 to-blue-600 flex items-center justify-center flex-shrink-0">
                  <AlertCircle className="w-7 h-7 text-white" />
                </div>
                <div className="flex-1">
                  <h3 className="text-2xl font-bold text-gray-900 mb-2">Possible Condition</h3>
                  <p className="text-xl text-gray-700">{analysis.condition}</p>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4 mb-6">
                <div className="bg-white rounded-xl p-4 border border-gray-200">
                  <p className="text-sm text-gray-600 mb-1">Risk Level</p>
                  <div className="flex items-center gap-2">
                    <div className={`w-3 h-3 rounded-full ${RISK_DOT_CLASS[analysis.riskLevel]}`} />
                    <p className="text-lg font-bold text-gray-900">{analysis.riskLevel}</p>
                  </div>
                </div>
                <div className="bg-white rounded-xl p-4 border border-gray-200">
                  <p className="text-sm text-gray-600 mb-1">Confidence</p>
                  <p className="text-lg font-bold text-gray-900">{analysis.confidence}</p>
                </div>
              </div>

              <div className="bg-blue-50 rounded-xl p-4 border border-blue-200">
                <div className="flex items-center gap-2 mb-2">
                  <Stethoscope className="w-5 h-5 text-blue-600" />
                  <p className="font-medium text-blue-900">Suggested Doctor Specialization</p>
                </div>
                <p className="text-blue-700 text-lg">{analysis.specialization}</p>
              </div>
            </div>

            <div className="bg-white rounded-2xl shadow-xl p-8">
              <div className="flex items-center gap-3 mb-6">
                <div className="w-12 h-12 rounded-xl bg-gradient-to-br from-cyan-500 to-blue-500 flex items-center justify-center">
                  <MapPin className="w-6 h-6 text-white" />
                </div>
                <h3 className="text-2xl font-bold text-gray-900">Nearby Hospitals and Doctor List</h3>
              </div>

              <div className="space-y-3">
                {analysis.nearbyHospitals.map((hospital, index) => (
                  <div key={index} className="p-4 bg-cyan-50 rounded-xl border border-cyan-200">
                    <div className="flex items-start justify-between gap-4 mb-3">
                      <div>
                        <div className="flex items-center gap-2">
                          <MapPin className="w-5 h-5 text-cyan-700" />
                          <p className="text-lg font-bold text-gray-900">{hospital.name}</p>
                        </div>
                        {hospital.address && (
                          <p className="text-sm text-gray-600 mt-1">{hospital.address}</p>
                        )}
                        <div className="flex items-center gap-3 text-sm text-gray-700 mt-1">
                          <span className="flex items-center gap-1">
                            <MapPin className="w-4 h-4 text-cyan-700" />
                            {hospital.distance}
                          </span>
                          <span className="flex items-center gap-1">
                            <Star className="w-4 h-4 text-amber-500 fill-amber-500" />
                            {hospital.rating}
                          </span>
                        </div>
                        <div className="flex flex-wrap items-center gap-3 text-sm mt-2">
                          {hospital.phone && (
                            <span className="flex items-center gap-1 text-gray-700">
                              <Phone className="w-4 h-4 text-cyan-700" />
                              {hospital.phone}
                            </span>
                          )}
                          {hospital.mapsUrl && (
                            <a
                              href={hospital.mapsUrl}
                              target="_blank"
                              rel="noreferrer"
                              className="inline-flex items-center gap-1 text-blue-700 font-medium hover:underline"
                            >
                              <ExternalLink className="w-4 h-4" />
                              View on Google Maps
                            </a>
                          )}
                        </div>
                      </div>
                    </div>

                    <div className="space-y-2">
                      {hospital.doctors.map((doctor, dIndex) => (
                        <div
                          key={dIndex}
                          className="flex items-start gap-2 p-3 bg-white rounded-lg border border-cyan-100"
                        >
                          <UserRound className="w-5 h-5 text-cyan-700 mt-0.5 flex-shrink-0" />
                          <div>
                            <p className="font-medium text-gray-900">{doctor.name}</p>
                            <p className="text-sm text-gray-700">
                              {doctor.specialization} - {doctor.experience}
                            </p>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <div className="bg-white rounded-2xl shadow-xl p-8">
              <div className="flex items-center gap-3 mb-6">
                <div className="w-12 h-12 rounded-xl bg-gradient-to-br from-blue-500 to-cyan-500 flex items-center justify-center">
                  <CheckCircle2 className="w-6 h-6 text-white" />
                </div>
                <h3 className="text-2xl font-bold text-gray-900">Hospital Visit Checklist</h3>
              </div>

              <div className="space-y-3">
                {analysis.hospitalChecklist.map((item, index) => (
                  <div
                    key={index}
                    className="flex items-start gap-3 p-4 bg-blue-50 rounded-xl border border-blue-200"
                  >
                    <CheckCircle2 className="w-5 h-5 text-blue-600 flex-shrink-0 mt-0.5" />
                    <p className="text-gray-700">{item}</p>
                  </div>
                ))}
              </div>

              <div className="mt-6 p-4 bg-yellow-50 rounded-xl border border-yellow-200 flex items-start gap-3">
                <AlertTriangle className="w-5 h-5 text-yellow-600 flex-shrink-0 mt-0.5" />
                <p className="text-sm text-yellow-800">
                  <strong>Disclaimer:</strong> This is an AI-generated preliminary assessment. Please
                  consult with a qualified healthcare professional for accurate diagnosis and treatment.
                </p>
              </div>
            </div>

            <button
              onClick={() => navigate('/dashboard')}
              className="w-full py-4 px-6 bg-gradient-to-r from-purple-600 to-blue-600 text-white rounded-2xl font-medium hover:from-purple-700 hover:to-blue-700 transition-all shadow-lg hover:shadow-xl"
            >
              Back to Dashboard
            </button>
          </div>
        )}
      </main>
    </div>
  );
}
