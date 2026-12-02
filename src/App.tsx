import React from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { ErrorBoundary } from './components/ErrorBoundary';
import { AppDataProvider, useAppData } from './contexts/AppDataContext';
import { ToastProvider } from './contexts/ToastContext';
import { AppShell } from './layouts/AppShell';
import { AuditLogPage } from './pages/AuditLogPage';
import { CandidatesPage } from './pages/CandidatesPage';
import { DashboardPage } from './pages/DashboardPage';
import { EventsManagementPage } from './pages/EventsManagementPage';
import { InvitationsPage } from './pages/InvitationsPage';
import { LoginPage } from './pages/LoginPage';
import { MonitoringPage } from './pages/MonitoringPage';
import { RegistrationPortalPage } from './pages/RegistrationPortalPage';
import { ReportsPage } from './pages/ReportsPage';
import { ResultsAndRankingsPage } from './pages/ResultsAndRankingsPage';
import { SystemSettingsPage } from './pages/SystemSettingsPage';
import { UsersManagementPage } from './pages/UsersManagementPage';
import { VerificationPage } from './pages/VerificationPage';
import {
  ParticipationStatusPage,
  ProfilePage,
  RegistrationStatusPage,
  VotingInfoPage,
} from './pages/VoterStatusAndInfoPage';
import { VotingPage } from './pages/VotingPage';
import type { UserRole } from './types';

const RoleGuard: React.FC<{
  allowed: UserRole[];
  children: React.ReactNode;
}> = ({ allowed, children }) => {
  const { currentUser } = useAppData();
  if (!currentUser) return <Navigate to="/" replace />;
  if (!allowed.includes(currentUser.role)) {
    return <Navigate to="/" replace />;
  }
  return <>{children}</>;
};

const AppRoutes: React.FC = () => {
  const { authReady, currentUser, pendingActivation, emailVerificationRequired } = useAppData();

  if (!authReady) {
    return (
      <div className="min-h-screen bg-[#F4F8F7] flex items-center justify-center p-6">
        <div className="text-center space-y-3">
          <div className="w-10 h-10 rounded-full border-4 border-[#E3ECE9] border-t-[#087F75] animate-spin mx-auto" />
          <p className="text-sm font-medium text-[#71817E]">
            Memuat portal pendaftaran calon penguji UKIN-UKPPPG...
          </p>
        </div>
      </div>
    );
  }

  if (!currentUser || pendingActivation || emailVerificationRequired) {
    return <LoginPage />;
  }

  return (
    <AppShell>
      <Routes>
        <Route path="/" element={<DashboardPage />} />

        {/* Super Admin Only */}
        <Route
          path="/users"
          element={
            <RoleGuard allowed={['super_admin']}>
              <UsersManagementPage />
            </RoleGuard>
          }
        />
        <Route path="/voters" element={<Navigate to="/users" replace />} />
        <Route
          path="/settings"
          element={
            <RoleGuard allowed={['super_admin']}>
              <SystemSettingsPage />
            </RoleGuard>
          }
        />

        {/* Super Admin & Pimpinan */}
        <Route
          path="/audit-logs"
          element={
            <RoleGuard allowed={['super_admin', 'pimpinan']}>
              <AuditLogPage />
            </RoleGuard>
          }
        />

        {/* Super Admin & Admin / Verifikator */}
        <Route
          path="/invitations"
          element={
            <RoleGuard allowed={['super_admin', 'admin']}>
              <InvitationsPage />
            </RoleGuard>
          }
        />
        <Route
          path="/verification"
          element={
            <RoleGuard allowed={['super_admin', 'admin']}>
              <VerificationPage />
            </RoleGuard>
          }
        />
        <Route
          path="/events"
          element={
            <RoleGuard allowed={['super_admin', 'admin']}>
              <EventsManagementPage />
            </RoleGuard>
          }
        />
        <Route
          path="/monitoring"
          element={
            <RoleGuard allowed={['super_admin', 'admin']}>
              <MonitoringPage />
            </RoleGuard>
          }
        />

        {/* Shared Candidates Directory */}
        <Route path="/candidates" element={<CandidatesPage />} />

        {/* Super Admin, Admin, & Pimpinan */}
        <Route
          path="/results"
          element={
            <RoleGuard allowed={['super_admin', 'admin', 'pimpinan']}>
              <ResultsAndRankingsPage mode="results" />
            </RoleGuard>
          }
        />
        <Route
          path="/reports"
          element={
            <RoleGuard allowed={['super_admin', 'admin', 'pimpinan']}>
              <ReportsPage />
            </RoleGuard>
          }
        />

        {/* Pimpinan Specific */}
        <Route
          path="/rankings"
          element={
            <RoleGuard allowed={['pimpinan', 'super_admin']}>
              <ResultsAndRankingsPage mode="rankings" />
            </RoleGuard>
          }
        />
        <Route
          path="/analysis"
          element={
            <RoleGuard allowed={['pimpinan', 'super_admin']}>
              <ResultsAndRankingsPage mode="analysis" />
            </RoleGuard>
          }
        />
        <Route
          path="/history"
          element={
            <RoleGuard allowed={['pimpinan', 'super_admin', 'admin']}>
              <EventsManagementPage historyOnly />
            </RoleGuard>
          }
        />

        {/* Calon Penguji & Pemilih Routes */}
        <Route
          path="/pendaftaran"
          element={
            <RoleGuard allowed={['calon_penguji', 'pemilih']}>
              <RegistrationPortalPage />
            </RoleGuard>
          }
        />
        <Route
          path="/status-pendaftaran"
          element={
            <RoleGuard allowed={['calon_penguji', 'pemilih']}>
              <RegistrationStatusPage />
            </RoleGuard>
          }
        />
        <Route
          path="/voting-info"
          element={
            <RoleGuard allowed={['calon_penguji', 'pemilih']}>
              <VotingInfoPage />
            </RoleGuard>
          }
        />
        <Route
          path="/vote"
          element={
            <RoleGuard allowed={['pemilih']}>
              <VotingPage />
            </RoleGuard>
          }
        />
        <Route
          path="/participation"
          element={
            <RoleGuard allowed={['calon_penguji', 'pemilih']}>
              <ParticipationStatusPage />
            </RoleGuard>
          }
        />
        <Route path="/profile" element={<ProfilePage />} />

        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </AppShell>
  );
};

export default function App() {
  return (
    <ErrorBoundary>
      <ToastProvider>
        <AppDataProvider>
          <BrowserRouter>
            <AppRoutes />
          </BrowserRouter>
        </AppDataProvider>
      </ToastProvider>
    </ErrorBoundary>
  );
}
