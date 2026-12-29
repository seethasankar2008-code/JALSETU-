import React from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { I18nProvider } from './i18n';
import { AuthProvider } from './context/AuthContext';
import { MonsoonProvider } from './context/MonsoonContext';
import { MonsoonRainCanvas } from './components/monsoon/MonsoonRainCanvas';
import { Layout } from './components/Layout';
import { HomePage } from './pages/HomePage';
import { AboutPage } from './pages/AboutPage';
import { HowItWorksPage } from './pages/HowItWorksPage';
import { GisExplorerPage } from './pages/GisExplorerPage';
import { DigitalTwinPage } from './pages/DigitalTwinPage';
import { VisionLabPage } from './pages/VisionLabPage';
import { WaterIntelligencePage } from './pages/WaterIntelligencePage';
import { ReportIssuePage } from './pages/ReportIssuePage';
import { TrackReportPage } from './pages/TrackReportPage';
import { LoginPage } from './pages/LoginPage';
import { CitizenPortal } from './pages/citizen/CitizenPortal';
import { AuthorityPortal } from './pages/authority/AuthorityPortal';
import { AdminPortal } from './pages/admin/AdminPortal';

export default function App() {
  return (
    <I18nProvider>
      <MonsoonProvider>
        <AuthProvider>
          <BrowserRouter>
            <MonsoonRainCanvas />
            <Layout>
              <Routes>
                <Route path="/" element={<HomePage />} />
                <Route path="/about" element={<AboutPage />} />
                <Route path="/how-it-works" element={<HowItWorksPage />} />
                <Route path="/gis" element={<GisExplorerPage />} />
                <Route path="/digital-twin" element={<DigitalTwinPage />} />
                <Route path="/vision" element={<VisionLabPage />} />
                <Route path="/intelligence" element={<WaterIntelligencePage />} />
                <Route path="/report" element={<ReportIssuePage />} />
                <Route path="/track" element={<TrackReportPage />} />
                <Route path="/login" element={<LoginPage />} />
                <Route path="/citizen" element={<CitizenPortal />} />
                <Route path="/authority" element={<AuthorityPortal />} />
                <Route path="/admin" element={<AdminPortal />} />
                <Route path="*" element={<Navigate to="/" replace />} />
              </Routes>
            </Layout>
          </BrowserRouter>
        </AuthProvider>
      </MonsoonProvider>
    </I18nProvider>
  );
}
