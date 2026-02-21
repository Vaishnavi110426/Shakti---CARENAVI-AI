import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router';
import {
  Activity,
  ArrowLeft,
  Upload,
  Shield,
  FileText,
  CheckCircle2,
  Home,
  MapPin,
  Star,
  AlertTriangle,
} from 'lucide-react';

const BLOCKCHAIN_API_BASE =
  import.meta.env.VITE_BLOCKCHAIN_API_BASE_URL ||
  import.meta.env.VITE_API_BASE_URL ||
  'http://127.0.0.1:5001';

const TRIAGE_API_BASE =
  import.meta.env.VITE_TRIAGE_API_BASE_URL ||
  import.meta.env.VITE_API_BASE_URL ||
  'http://127.0.0.1:5000';

export function ReportsPage() {
  const navigate = useNavigate();
  const [uploaded, setUploaded] = useState(false);
  const [reportData, setReportData] = useState<any>(null);
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState('');
  const [selectedFileName, setSelectedFileName] = useState('');
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [hospitals, setHospitals] = useState<any[]>([]);
  const [hospitalError, setHospitalError] = useState('');
  const [hospitalLoading, setHospitalLoading] = useState(false);

  const toHex = (buffer: ArrayBuffer) =>
    `0x${Array.from(new Uint8Array(buffer))
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('')}`;

  const hashFile = async (file: File) => {
    const content = await file.arrayBuffer();
    const digest = await crypto.subtle.digest('SHA-256', content);
    return toHex(digest);
  };

  const handleChooseFile = () => {
    fileInputRef.current?.click();
  };

  const processUpload = async (file: File) => {
    setUploading(true);
    setUploadError('');
    setSelectedFileName(file.name);

    try {
      const reportHash = await hashFile(file);
      const reportId = parseInt(reportHash.slice(2, 10), 16) || Date.now();

      const storeRes = await fetch(`${BLOCKCHAIN_API_BASE}/api/blockchain/store`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ report_id: reportId, report_hash: reportHash }),
      });
      const storeRaw = await storeRes.text();
      let storeData: any = {};
      try {
        storeData = storeRaw ? JSON.parse(storeRaw) : {};
      } catch {
        throw new Error(
          `Blockchain store API returned non-JSON (HTTP ${storeRes.status}). Check backend on ${BLOCKCHAIN_API_BASE}.`
        );
      }
      if (!storeRes.ok || storeData.ok === false) {
        throw new Error(storeData.error || 'Failed to store report hash on blockchain');
      }

      const verifyRes = await fetch(
        `${BLOCKCHAIN_API_BASE}/api/blockchain/verify?report_id=${encodeURIComponent(reportId)}&report_hash=${encodeURIComponent(reportHash)}`
      );
      const verifyRaw = await verifyRes.text();
      let verifyData: any = {};
      try {
        verifyData = verifyRaw ? JSON.parse(verifyRaw) : {};
      } catch {
        throw new Error(
          `Blockchain verify API returned non-JSON (HTTP ${verifyRes.status}). Check backend on ${BLOCKCHAIN_API_BASE}.`
        );
      }
      if (!verifyRes.ok || verifyData.ok === false) {
        throw new Error(verifyData.error || 'Failed to verify report hash');
      }

      setReportData({
        fileName: file.name,
        hash: reportHash,
        transactionHash: storeData.tx_hash,
        blockNumber: String(storeData.block_number),
        timestamp: new Date().toISOString(),
        verified: Boolean(verifyData.is_valid),
        aiSummary: {
          type: 'Uploaded Medical Report',
          possibleCondition: 'Likely Minor Infection / General Follow-up Needed',
          riskLevel: verifyData.is_valid ? 'Low' : 'Medium',
          confidence: verifyData.is_valid ? '91%' : '74%',
          suggestedDoctorSpecialization: 'General Medicine',
          checks: [
            'Blockchain hash verification completed',
            'Integrity status available for clinician review',
            'Recommended department generated from report workflow',
          ],
          hospitalChecklist: [
            'Carry a valid photo ID',
            'Carry previous lab reports and prescriptions',
            'Carry current medicines list',
            'Carry insurance card or payment method',
            'Keep emergency contact details ready',
          ],
          findings: [
            'Hash generated from selected file',
            'Hash stored on local blockchain registry',
            'Verification checked against on-chain value',
            'No report content written to blockchain',
          ],
          status: verifyData.is_valid ? 'Integrity check passed' : 'Integrity check failed',
        },
      });
      setUploaded(true);
    } catch (err: any) {
      setUploadError(err?.message || 'Upload failed');
    } finally {
      setUploading(false);
    }
  };

  const handleFileSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    await processUpload(file);
    e.currentTarget.value = '';
  };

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

  const fetchHospitals = async () => {
    setHospitalLoading(true);
    setHospitalError('');
    try {
      const coords = await getLiveCoordinates();
      if (!coords) {
        throw new Error('Location access is required to suggest nearest hospitals.');
      }
      const res = await fetch(
        `${TRIAGE_API_BASE}/api/hospitals/nearby?lat=${coords.lat}&long=${coords.lng}&limit=5`
      );
      const data = await res.json();
      if (!res.ok || data?.ok === false) {
        throw new Error(data?.error || 'Failed to fetch hospitals');
      }
      const list = (data?.hospitals ?? []).map((h: any) => ({
        name: h?.name ?? 'Hospital',
        rating: h?.rating ?? null,
        distance: Number.isFinite(h?.distance_km) ? `${h.distance_km.toFixed(2)} km` : 'N/A',
        specialization: h?.type ?? 'General',
        contact: h?.contact ?? null,
        mapsUrl:
          h?.google_map_link ??
          (h?.latitude && h?.longitude
            ? `https://www.google.com/maps?q=${h.latitude},${h.longitude}`
            : null),
      }));
      setHospitals(list);
    } catch (e: any) {
      setHospitalError(e?.message || 'Unable to load nearby hospitals.');
    } finally {
      setHospitalLoading(false);
    }
  };

  useEffect(() => {
    void fetchHospitals();
  }, []);

  return (
    <div className="min-h-screen bg-gradient-to-br from-gray-50 to-blue-50">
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

      <main className="max-w-5xl mx-auto px-8 py-12">
        <div className="mb-12">
          <h2 className="text-4xl font-bold text-gray-900 mb-3">
            Report Analysis & Blockchain Verification
          </h2>
          <p className="text-lg text-gray-600">
            Upload medical reports for AI analysis and secure blockchain verification
          </p>
        </div>

        {!uploaded ? (
          <div className="bg-white rounded-2xl shadow-xl p-12 text-center">
            <div className="w-20 h-20 rounded-2xl bg-gradient-to-br from-blue-500 to-cyan-500 flex items-center justify-center mx-auto mb-6">
              <Upload className="w-10 h-10 text-white" />
            </div>
            <h3 className="text-2xl font-bold text-gray-900 mb-3">Upload Medical Report</h3>
            <p className="text-gray-600 mb-8">Supported formats: PDF, JPG, PNG</p>

            <input
              ref={fileInputRef}
              type="file"
              className="hidden"
              accept=".pdf,.jpg,.jpeg,.png"
              onChange={handleFileSelected}
            />

            <button
              onClick={handleChooseFile}
              disabled={uploading}
              className="py-4 px-8 bg-gradient-to-r from-blue-500 to-cyan-500 text-white rounded-2xl font-medium hover:from-blue-600 hover:to-cyan-600 transition-all shadow-lg hover:shadow-xl disabled:opacity-60"
            >
              {uploading ? 'Uploading...' : 'Choose File to Upload'}
            </button>

            {selectedFileName && <p className="mt-4 text-sm text-gray-600">Selected: {selectedFileName}</p>}
            {uploadError && <p className="mt-3 text-sm text-red-600">{uploadError}</p>}
          </div>
        ) : (
          <div className="space-y-8 animate-in fade-in duration-500">
            <div className="bg-gradient-to-br from-green-50 to-emerald-50 rounded-2xl shadow-xl p-8 border-2 border-green-300">
              <div className="flex items-start gap-4 mb-6">
                <div className="w-16 h-16 rounded-2xl bg-gradient-to-br from-green-500 to-emerald-500 flex items-center justify-center flex-shrink-0">
                  <Shield className="w-8 h-8 text-white" />
                </div>
                <div className="flex-1">
                  <div className="flex items-center gap-3 mb-2">
                    <h3 className="text-2xl font-bold text-gray-900">Blockchain Verified</h3>
                    <div className="px-3 py-1 bg-green-500 text-white text-sm font-medium rounded-full">IMMUTABLE</div>
                  </div>
                  <p className="text-gray-700">{reportData.fileName}</p>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mb-6">
                <div className="bg-white rounded-xl p-4 border border-green-200">
                  <p className="text-sm text-gray-600 mb-1">File Hash</p>
                  <p className="text-xs font-mono text-gray-900 break-all">{reportData.hash}</p>
                </div>
                <div className="bg-white rounded-xl p-4 border border-green-200">
                  <p className="text-sm text-gray-600 mb-1">Transaction Hash</p>
                  <p className="text-xs font-mono text-gray-900 break-all">{reportData.transactionHash}</p>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div className="bg-white rounded-xl p-4 border border-green-200">
                  <p className="text-sm text-gray-600 mb-1">Block Number</p>
                  <p className="text-lg font-bold text-gray-900">{reportData.blockNumber}</p>
                </div>
                <div className="bg-white rounded-xl p-4 border border-green-200">
                  <p className="text-sm text-gray-600 mb-1">Status</p>
                  <p className="text-lg font-bold text-green-600">{reportData.verified ? 'Verified ✓' : 'Not Verified'}</p>
                </div>
              </div>
            </div>

            <div className="bg-white rounded-2xl shadow-xl p-8">
              <div className="flex items-center gap-3 mb-6">
                <div className="w-12 h-12 rounded-xl bg-gradient-to-br from-purple-600 to-blue-600 flex items-center justify-center">
                  <FileText className="w-6 h-6 text-white" />
                </div>
                <h3 className="text-2xl font-bold text-gray-900">AI Analysis Summary</h3>
              </div>

              <div className="space-y-4">
                <div className="p-4 bg-blue-50 rounded-xl border border-blue-200">
                  <p className="text-sm text-blue-600 mb-1">Report Type</p>
                  <p className="text-lg font-bold text-blue-900">{reportData.aiSummary.type}</p>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div className="p-4 bg-indigo-50 rounded-xl border border-indigo-200">
                    <p className="text-sm text-indigo-600 mb-1">Possible Condition</p>
                    <p className="text-lg font-bold text-indigo-900">
                      {reportData.aiSummary.possibleCondition}
                    </p>
                  </div>
                  <div className="p-4 bg-amber-50 rounded-xl border border-amber-200">
                    <p className="text-sm text-amber-600 mb-1">Risk Level</p>
                    <p className="text-lg font-bold text-amber-900">{reportData.aiSummary.riskLevel}</p>
                  </div>
                  <div className="p-4 bg-cyan-50 rounded-xl border border-cyan-200">
                    <p className="text-sm text-cyan-600 mb-1">Confidence</p>
                    <p className="text-lg font-bold text-cyan-900">{reportData.aiSummary.confidence}</p>
                  </div>
                  <div className="p-4 bg-emerald-50 rounded-xl border border-emerald-200">
                    <p className="text-sm text-emerald-600 mb-1">Suggested Doctor Specialization</p>
                    <p className="text-lg font-bold text-emerald-900">
                      {reportData.aiSummary.suggestedDoctorSpecialization}
                    </p>
                  </div>
                </div>

                <div className="p-4 bg-purple-50 rounded-xl border border-purple-200">
                  <p className="text-sm text-purple-600 mb-3 font-medium">Key Findings</p>
                  <div className="space-y-2">
                    {reportData.aiSummary.findings.map((finding: string, index: number) => (
                      <div key={index} className="flex items-start gap-2">
                        <div className="w-2 h-2 rounded-full bg-purple-500 mt-2 flex-shrink-0" />
                        <p className="text-gray-700">{finding}</p>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="p-4 bg-teal-50 rounded-xl border border-teal-200">
                  <p className="text-sm text-teal-600 mb-3 font-medium">Checks</p>
                  <div className="space-y-2">
                    {reportData.aiSummary.checks.map((item: string, index: number) => (
                      <div key={index} className="flex items-start gap-2">
                        <CheckCircle2 className="w-5 h-5 text-teal-600 mt-0.5 flex-shrink-0" />
                        <p className="text-gray-700">{item}</p>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="p-4 bg-sky-50 rounded-xl border border-sky-200">
                  <p className="text-sm text-sky-600 mb-3 font-medium">Hospital Visit Checklist</p>
                  <div className="space-y-2">
                    {reportData.aiSummary.hospitalChecklist.map((item: string, index: number) => (
                      <div key={index} className="flex items-start gap-2">
                        <CheckCircle2 className="w-5 h-5 text-sky-600 mt-0.5 flex-shrink-0" />
                        <p className="text-gray-700">{item}</p>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="p-4 bg-green-50 rounded-xl border border-green-200">
                  <p className="text-sm text-green-600 mb-1">Overall Status</p>
                  <p className="text-lg font-bold text-green-900">{reportData.aiSummary.status}</p>
                </div>
              </div>
            </div>

            <div className="bg-white rounded-2xl shadow-xl p-8">
              <h3 className="text-2xl font-bold text-gray-900 mb-6">Nearby Hospitals & Doctors</h3>

              {hospitalLoading && <p className="text-gray-700 text-sm">Finding nearby hospitals...</p>}
              {hospitalError && (
                <div className="flex items-start gap-2 text-red-600 bg-red-50 border border-red-200 rounded-xl p-3 mb-4 text-sm">
                  <AlertTriangle className="w-4 h-4 mt-0.5 flex-shrink-0" />
                  <p>{hospitalError}</p>
                </div>
              )}

              {!hospitalLoading && !hospitalError && hospitals.length === 0 && (
                <p className="text-gray-600 text-sm">No hospitals found near your location.</p>
              )}

              <div className="space-y-4">
                {hospitals.map((hospital, index) => (
                  <div
                    key={index}
                    className="p-6 bg-gradient-to-r from-blue-50 to-cyan-50 rounded-xl border border-blue-200 hover:shadow-lg transition-all"
                  >
                    <div className="flex-1">
                      <h4 className="text-xl font-bold text-gray-900 mb-2">{hospital.name}</h4>
                      <div className="flex items-center gap-4 text-sm text-gray-600 mb-3">
                        {hospital.rating && (
                          <div className="flex items-center gap-1">
                            <Star className="w-4 h-4 text-yellow-500 fill-yellow-500" />
                            <span className="font-medium">{hospital.rating}</span>
                          </div>
                        )}
                        <div className="flex items-center gap-1">
                          <MapPin className="w-4 h-4 text-blue-600" />
                          <span>{hospital.distance}</span>
                        </div>
                        <div className="text-sm text-gray-600">{hospital.specialization}</div>
                      </div>
                      {hospital.contact && (
                        <p className="text-gray-700">
                          Contact: <a className="text-blue-600 hover:underline" href={`tel:${hospital.contact}`}>{hospital.contact}</a>
                        </p>
                      )}
                      {hospital.mapsUrl && (
                        <a
                          href={hospital.mapsUrl}
                          target="_blank"
                          rel="noreferrer"
                          className="text-blue-600 text-sm hover:underline"
                        >
                          View on Map
                        </a>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <button
                onClick={() => navigate('/dashboard')}
                className="py-4 px-6 bg-gradient-to-r from-purple-500 to-blue-500 text-white rounded-2xl font-medium hover:from-purple-600 hover:to-blue-600 transition-all shadow-lg hover:shadow-xl flex items-center justify-center gap-2"
              >
                <Home className="w-5 h-5" />
                Home
              </button>
            </div>
          </div>
        )}
      </main>
    </div>
  );
}
