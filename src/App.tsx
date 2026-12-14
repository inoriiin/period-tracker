import { HashRouter, Route, Routes } from 'react-router-dom';
import { AuthProvider, useAuth } from './auth/AuthProvider';
import LoginScreen from './auth/LoginScreen';
import Layout from './components/Layout';
import Loading from './components/Loading';
import ServerError from './components/ServerError';
import { DataProvider, useData } from './data/DataProvider';
import { configured } from './lib/config';
import { useTheme } from './hooks/useTheme';
import CalendarPage from './pages/CalendarPage';
import HomePage from './pages/HomePage';
import MedDetailPage from './pages/MedDetailPage';
import MedsPage from './pages/MedsPage';
import InsightsPage from './pages/InsightsPage';
import SettingsPage from './pages/SettingsPage';

function DataGate() {
  const { loading, error, reload } = useData();
  if (loading) return <Loading />;
  if (error) return <ServerError onRetry={() => void reload()} />;
  return (
    <Routes>
      <Route element={<Layout />}>
        <Route path="/" element={<HomePage />} />
        <Route path="/calendar" element={<CalendarPage />} />
        <Route path="/meds" element={<MedsPage />} />
        <Route path="/meds/:id" element={<MedDetailPage />} />
        <Route path="/insights" element={<InsightsPage />} />
        <Route path="/settings" element={<SettingsPage />} />
      </Route>
    </Routes>
  );
}

function Gate() {
  const { session, loading } = useAuth();
  if (loading) return <Loading />;
  if (!session) return <LoginScreen />;
  return (
    <DataProvider>
      <DataGate />
    </DataProvider>
  );
}

export default function App() {
  useTheme();
  if (!configured) {
    return (
      <main className="login-screen">
        <div className="login-card">
          <h1 className="retro">App not configured</h1>
          <p>
            Set VITE_SUPABASE_URL / VITE_SUPABASE_ANON_KEY / VITE_LOGIN_EMAIL
            and rebuild.
          </p>
        </div>
      </main>
    );
  }
  return (
    <AuthProvider>
      <HashRouter>
        <Gate />
      </HashRouter>
    </AuthProvider>
  );
}
