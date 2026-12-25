import { lazy, Suspense } from 'react';
import { Navigate, Route, Routes } from 'react-router-dom';
import AppLayout from './layouts/AppLayout';
import LoadingScreen from './components/common/LoadingScreen';
import StorageHydrator from './components/common/StorageHydrator';
import PwaUpdatePrompt from './components/common/PwaUpdatePrompt';
import AppErrorBoundary from './components/common/AppErrorBoundary';
import NetworkStatus from './components/common/NetworkStatus';

const HomePage = lazy(() => import('./pages/HomePage'));
const FortunePage = lazy(() => import('./pages/FortunePage'));
const ProfilePage = lazy(() => import('./pages/ProfilePage'));
const ReportPage = lazy(() => import('./pages/ReportPage'));
const DailyPage = lazy(() => import('./pages/DailyPage'));
const TarotPage = lazy(() => import('./pages/TarotPage'));
const PalmPage = lazy(() => import('./pages/PalmPage'));
const BarnumMirrorPage = lazy(() => import('./pages/BarnumMirrorPage'));
const RitualPage = lazy(() => import('./pages/RitualPage'));
const CosmicImprintPage = lazy(() => import('./pages/CosmicImprintPage'));
const SharedProfilePage = lazy(() => import('./pages/SharedProfilePage'));
const NarrativePage = lazy(() => import('./pages/NarrativePage'));
const TimeCapsulePage = lazy(() => import('./pages/TimeCapsulePage'));
const SynastryPage = lazy(() => import('./pages/SynastryPage'));
const TimelinePage = lazy(() => import('./pages/TimelinePage'));
const AboutPage = lazy(() => import('./pages/AboutPage'));
const PrivacyPage = lazy(() => import('./pages/PrivacyPage'));
const SettingsPage = lazy(() => import('./pages/SettingsPage'));
const LabPage = lazy(() => import('./pages/LabPage'));
const YearAheadPage = lazy(() => import('./pages/YearAheadPage'));

export default function App() {
  return (
    <><StorageHydrator /><PwaUpdatePrompt /><NetworkStatus /><AppErrorBoundary><Suspense fallback={<LoadingScreen />}>
      <Routes>
        <Route element={<AppLayout />}>
          <Route index element={<HomePage />} />
          <Route path="fortune" element={<FortunePage />} />
          <Route path="profile" element={<ProfilePage />} />
          <Route path="report" element={<ReportPage />} />
          <Route path="daily" element={<DailyPage />} />
          <Route path="tarot" element={<TarotPage />} />
          <Route path="palm" element={<PalmPage />} />
          <Route path="mirror" element={<BarnumMirrorPage />} />
          <Route path="ritual" element={<RitualPage />} />
          <Route path="imprint" element={<CosmicImprintPage />} />
          <Route path="shared" element={<SharedProfilePage />} />
          <Route path="narrative" element={<NarrativePage />} />
          <Route path="capsule" element={<TimeCapsulePage />} />
          <Route path="synastry" element={<SynastryPage />} />
          <Route path="timeline" element={<TimelinePage />} />
          <Route path="year" element={<YearAheadPage />} />
          <Route path="about" element={<AboutPage />} />
          <Route path="privacy" element={<PrivacyPage />} />
          <Route path="settings" element={<SettingsPage />} />
          {/* 實驗室：收納主動線之外的功能。原有網址一個都沒動，舊連結照樣能開。 */}
          <Route path="lab" element={<LabPage />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Route>
      </Routes>
    </Suspense></AppErrorBoundary></>
  );
}
