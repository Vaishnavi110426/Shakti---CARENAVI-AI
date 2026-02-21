import { useMemo } from 'react';
import { useNavigate } from 'react-router';
import { Activity, FileText, LogOut, User, Link2, AlertTriangle } from 'lucide-react';
import { loadUserPayload } from '../utils/userProfile';

export function DashboardPage() {
  const navigate = useNavigate();
  const userPayload = useMemo(() => loadUserPayload(), []);

  const handleLogout = () => {
    navigate('/');
  };

  const features = [
    {
      title: 'Symptoms',
      description: 'AI-powered symptom analysis for preliminary health assessment',
      icon: Activity,
      path: '/symptoms',
      gradient: 'from-purple-500 to-pink-500',
    },
    {
      title: 'Reports',
      description: 'Blockchain-verified medical report analysis and storage',
      icon: FileText,
      path: '/reports',
      gradient: 'from-blue-500 to-cyan-500',
    },
  ];

  return (
    <div className="min-h-screen bg-gradient-to-br from-gray-50 to-purple-50">
      <header className="bg-white border-b border-gray-200 shadow-sm">
        <div className="max-w-7xl mx-auto px-8 py-4 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-purple-600 to-blue-600 flex items-center justify-center">
              <Activity className="w-6 h-6 text-white" />
            </div>
            <h1 className="text-2xl font-bold text-gray-900">CARENAVI AI</h1>
          </div>

          <div className="flex items-center gap-4">
            <div className="flex items-center gap-2 px-4 py-2 bg-green-50 border border-green-200 rounded-xl">
              <Link2 className="w-4 h-4 text-green-600" />
              <span className="text-sm font-medium text-green-700">Connected to Blockchain</span>
              <span className="text-xs text-green-600 bg-green-100 px-2 py-0.5 rounded-full">Chain ID 31337</span>
            </div>

            <div className="flex items-center gap-3 px-4 py-2 bg-gray-100 rounded-xl">
              <div className="w-8 h-8 rounded-full bg-gradient-to-br from-purple-600 to-blue-600 flex items-center justify-center">
                <User className="w-5 h-5 text-white" />
              </div>
              <span className="font-medium text-gray-700">Dr. Admin</span>
            </div>

            <button
              onClick={handleLogout}
              className="flex items-center gap-2 px-4 py-2 bg-red-50 text-red-600 rounded-xl hover:bg-red-100 transition-colors"
            >
              <LogOut className="w-4 h-4" />
              <span className="font-medium">Logout</span>
            </button>
          </div>
        </div>
      </header>

      <main className="max-w-7xl mx-auto px-8 py-16">
        <div className="flex justify-end mb-4">
          <button
            onClick={() => navigate('/emergency')}
            className="flex items-center gap-2 px-4 py-2 bg-gradient-to-r from-red-500 to-rose-500 text-white rounded-xl font-medium shadow-sm hover:shadow transition"
          >
            <AlertTriangle className="w-4 h-4" />
            <span>Emergency</span>
          </button>
        </div>

        <div className="text-center mb-16">
          <h2 className="text-5xl font-bold text-gray-900 mb-4">Welcome to CARENAVI AI</h2>
          <p className="text-xl text-gray-600 max-w-2xl mx-auto">
            AI-driven healthcare with secure blockchain verification
          </p>
        </div>

        {/* QR feature removed as requested */}

        <div className="grid grid-cols-1 md:grid-cols-2 gap-8 justify-items-center">
          {features.map((feature) => (
            <div
              key={feature.title}
              onClick={() => navigate(feature.path)}
              className="group bg-white rounded-2xl p-8 shadow-lg hover:shadow-2xl transition-all cursor-pointer transform hover:-translate-y-2 w-full max-w-md"
            >
              <div className={`w-16 h-16 rounded-2xl bg-gradient-to-br ${feature.gradient} flex items-center justify-center mb-6 group-hover:scale-110 transition-transform`}>
                <feature.icon className="w-8 h-8 text-white" />
              </div>
              <h3 className="text-2xl font-bold text-gray-900 mb-3">{feature.title}</h3>
              <p className="text-gray-600 leading-relaxed">{feature.description}</p>
              <div className="mt-6 flex items-center text-purple-600 font-medium group-hover:gap-2 transition-all">
                <span>Get Started</span>
                <span className="opacity-0 group-hover:opacity-100 transition-opacity">{'->'}</span>
              </div>
            </div>
          ))}
        </div>
      </main>
    </div>
  );
}
