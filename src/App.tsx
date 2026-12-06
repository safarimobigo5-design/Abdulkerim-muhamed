import React from 'react';
import { BrowserRouter, Navigate, Route, Routes, useParams } from 'react-router-dom';
import { ErrorBoundary } from './components/ErrorBoundary.tsx';
import { OfflineIndicator } from './components/PWAControls.tsx';
import { QuranStudyScheduler } from './components/QuranStudyScheduler.tsx';
import { Card, EmptyState } from './components/ui.tsx';
import { ToastProvider } from './lib/api.tsx';
import { FirebaseProvider } from './lib/firebaseProvider.tsx';
import { I18nProvider, useI18n } from './lib/i18n.tsx';
import { ActivityPage } from './pages/ActivityPage.tsx';
import { AiCheckPage } from './pages/AiCheckPage.tsx';
import { AppShell } from './pages/AppShell.tsx';
import { AttendancePage } from './pages/AttendancePage.tsx';
import { CoursesPage } from './pages/CoursesPage.tsx';
import { DashboardPage } from './pages/DashboardPage.tsx';
import { EmbedFeedPage, EmbedLivePage, EmbedRegisterPage } from './pages/EmbedPages.tsx';
import { ExamsPage } from './pages/ExamsPage.tsx';
import { FollowupsPage } from './pages/FollowupsPage.tsx';
import { GroupsPage } from './pages/GroupsPage.tsx';
import { HomePage } from './pages/HomePage.tsx';
import { LeavePage } from './pages/LeavePage.tsx';
import { LiveStreamPage } from './pages/LiveStreamPage.tsx';
import { LoginPage } from './pages/LoginPage.tsx';
import { MeetingsPage } from './pages/MeetingsPage.tsx';
import { MyExamsPage } from './pages/MyExamsPage.tsx';
import { NotificationsPage } from './pages/NotificationsPage.tsx';
import { PayrollPage } from './pages/PayrollPage.tsx';
import { PublicLiveWatchPage } from './pages/PublicLiveWatchPage.tsx';
import { PublicNooraniyaPage } from './pages/PublicNooraniyaPage.tsx';
import { PublicQuranPage } from './pages/PublicQuranPage.tsx';
import { PublicSafinatPage } from './pages/PublicSafinatPage.tsx';
import { ReportsPage } from './pages/ReportsPage.tsx';
import { ResetPasswordPage } from './pages/ResetPasswordPage.tsx';
import { SetupPage } from './pages/SetupPage.tsx';
import { StudentsPage } from './pages/StudentsPage.tsx';
import { StudyAudioPage } from './pages/StudyAudioPage.tsx';
import { StudyBookPage } from './pages/StudyBookPage.tsx';
import { StudyCertificatePage } from './pages/StudyCertificatePage.tsx';
import { StudyHomePage } from './pages/StudyHomePage.tsx';
import { StudyLibraryPage } from './pages/StudyLibraryPage.tsx';
import { StudyManagePage } from './pages/StudyManagePage.tsx';
import { StudyQuizPage } from './pages/StudyQuizPage.tsx';
import { SubmissionsPage } from './pages/SubmissionsPage.tsx';
import { UsersPage } from './pages/UsersPage.tsx';
import { WebsiteCmsPage } from './pages/WebsiteCmsPage.tsx';
import { hasTab, isValidRole } from './shared/roles.ts';
import type { NavTab } from './shared/types.ts';

function Guard({ tab, children }: { tab: NavTab; children: React.ReactNode }) {
  const { role } = useParams<{ role: string }>();
  const { t } = useI18n();
  if (!isValidRole(role) || !hasTab(role, tab)) {
    return (
      <Card>
        <EmptyState message={t('noAccess')} />
      </Card>
    );
  }
  return <>{children}</>;
}

export default function App() {
  return (
    <ErrorBoundary>
      <I18nProvider>
        <ToastProvider>
          <OfflineIndicator />
          <FirebaseProvider>
            <BrowserRouter>
              <QuranStudyScheduler />
              <Routes>
            <Route path="/" element={<HomePage />} />
            <Route path="/live" element={<PublicLiveWatchPage />} />
            <Route path="/quran" element={<PublicQuranPage />} />
            <Route path="/nooraniya" element={<PublicNooraniyaPage />} />
            <Route path="/kitab" element={<PublicSafinatPage />} />
            <Route path="/embed/live" element={<EmbedLivePage />} />
            <Route path="/embed/register" element={<EmbedRegisterPage />} />
            <Route path="/embed/feed" element={<EmbedFeedPage />} />
            <Route path="/login/:role" element={<LoginPage />} />
            <Route path="/setup" element={<SetupPage />} />
            <Route path="/reset-password" element={<ResetPasswordPage />} />
            <Route path="/app/:role" element={<AppShell />}>
              <Route index element={<DashboardPage />} />
              <Route
                path="live"
                element={
                  <Guard tab="liveStream">
                    <LiveStreamPage />
                  </Guard>
                }
              />
              <Route
                path="website"
                element={
                  <Guard tab="websiteCms">
                    <WebsiteCmsPage />
                  </Guard>
                }
              />
              <Route
                path="users"
                element={
                  <Guard tab="users">
                    <UsersPage />
                  </Guard>
                }
              />
              <Route
                path="submissions"
                element={
                  <Guard tab="submissions">
                    <SubmissionsPage />
                  </Guard>
                }
              />
              <Route
                path="submissions/:id"
                element={
                  <Guard tab="submissions">
                    <SubmissionsPage />
                  </Guard>
                }
              />
              <Route
                path="attendance"
                element={
                  <Guard tab="attendance">
                    <AttendancePage />
                  </Guard>
                }
              />
              <Route
                path="activity"
                element={
                  <Guard tab="activity">
                    <ActivityPage />
                  </Guard>
                }
              />
              <Route
                path="payroll"
                element={
                  <Guard tab="payroll">
                    <PayrollPage />
                  </Guard>
                }
              />
              <Route
                path="students"
                element={
                  <Guard tab="students">
                    <StudentsPage />
                  </Guard>
                }
              />
              <Route
                path="groups"
                element={
                  <Guard tab="groups">
                    <GroupsPage />
                  </Guard>
                }
              />
              <Route
                path="courses"
                element={
                  <Guard tab="courses">
                    <CoursesPage />
                  </Guard>
                }
              />
              <Route
                path="exams"
                element={
                  <Guard tab="exams">
                    <ExamsPage />
                  </Guard>
                }
              />
              <Route
                path="my-exams"
                element={
                  <Guard tab="myExams">
                    <MyExamsPage />
                  </Guard>
                }
              />
              <Route
                path="reports"
                element={
                  <Guard tab="reports">
                    <ReportsPage />
                  </Guard>
                }
              />
              <Route
                path="leave"
                element={
                  <Guard tab="leave">
                    <LeavePage />
                  </Guard>
                }
              />
              <Route
                path="followups"
                element={
                  <Guard tab="followups">
                    <FollowupsPage />
                  </Guard>
                }
              />
              <Route
                path="ai-check"
                element={
                  <Guard tab="aiCheck">
                    <AiCheckPage />
                  </Guard>
                }
              />
              <Route
                path="notifications"
                element={
                  <Guard tab="notifications">
                    <NotificationsPage />
                  </Guard>
                }
              />
              <Route
                path="meetings"
                element={
                  <Guard tab="meetings">
                    <MeetingsPage />
                  </Guard>
                }
              />
              <Route
                path="study"
                element={
                  <Guard tab="studyHome">
                    <StudyHomePage />
                  </Guard>
                }
              />
              <Route
                path="study/library"
                element={
                  <Guard tab="studyLibrary">
                    <StudyLibraryPage />
                  </Guard>
                }
              />
              <Route
                path="study/book"
                element={
                  <Guard tab="studyBook">
                    <StudyBookPage />
                  </Guard>
                }
              />
              <Route
                path="study/audio"
                element={
                  <Guard tab="studyAudio">
                    <StudyAudioPage />
                  </Guard>
                }
              />
              <Route
                path="study/quiz"
                element={
                  <Guard tab="studyQuiz">
                    <StudyQuizPage />
                  </Guard>
                }
              />
              <Route
                path="study/manage"
                element={
                  <Guard tab="studyAdmin">
                    <StudyManagePage />
                  </Guard>
                }
              />
              <Route
                path="study/certificate/:attemptId"
                element={
                  <Guard tab="studyCertificate">
                    <StudyCertificatePage />
                  </Guard>
                }
              />
              <Route
                path="quran"
                element={
                  <Guard tab="quranStudy">
                    <PublicQuranPage embedded />
                  </Guard>
                }
              />
              <Route
                path="nooraniya"
                element={
                  <Guard tab="nooraniyaStudy">
                    <PublicNooraniyaPage embedded />
                  </Guard>
                }
              />
            </Route>
            <Route path="*" element={<Navigate to="/" replace />} />
              </Routes>
            </BrowserRouter>
          </FirebaseProvider>
        </ToastProvider>
      </I18nProvider>
    </ErrorBoundary>
  );
}
