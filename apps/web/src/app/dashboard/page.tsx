'use client';

export default function Dashboard() {
  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-900 to-slate-800">
      <nav className="bg-slate-900 shadow">
        <div className="max-w-7xl mx-auto px-4 py-4">
          <div className="flex justify-between items-center">
            <h1 className="text-2xl font-bold text-white">CodeLens AI</h1>
            <button className="px-4 py-2 bg-red-600 text-white rounded hover:bg-red-700">
              Logout
            </button>
          </div>
        </div>
      </nav>

      <main className="max-w-7xl mx-auto px-4 py-8">
        <div className="mb-8">
          <h2 className="text-3xl font-bold text-white">Dashboard</h2>
          <p className="text-slate-400 mt-2">Welcome to CodeLens AI</p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          <div className="bg-slate-800 rounded-lg shadow p-6">
            <h3 className="text-lg font-semibold text-white mb-2">Repositories</h3>
            <p className="text-slate-300">0 repositories</p>
          </div>
          <div className="bg-slate-800 rounded-lg shadow p-6">
            <h3 className="text-lg font-semibold text-white mb-2">Analyses</h3>
            <p className="text-slate-300">0 analyses</p>
          </div>
          <div className="bg-slate-800 rounded-lg shadow p-6">
            <h3 className="text-lg font-semibold text-white mb-2">API Usage</h3>
            <p className="text-slate-300">0 requests</p>
          </div>
        </div>
      </main>
    </div>
  );
}
