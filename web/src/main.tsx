import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AuthProvider, useAuth } from './auth';
import { Navbar } from './components/Navbar';
import { AdminPage } from './pages/admin/AdminPage';
import { AuthPage } from './pages/AuthPage';
import { EventDetailPage } from './pages/EventDetailPage';
import { EventsPage } from './pages/EventsPage';
import { LandingPage } from './pages/LandingPage';
import { MyBookingsPage } from './pages/MyBookingsPage';
import { DashboardSection } from './pages/organizer/DashboardSection';
import { DesignerSection } from './pages/organizer/DesignerSection';
import { OrdersSection } from './pages/organizer/OrdersSection';
import { OrganizerLayout } from './pages/organizer/OrganizerLayout';
import { ReportsSection } from './pages/organizer/ReportsSection';
import {
  AffiliatesSection, QuestionsSection, ScheduleSection, TicketsSection, WaitlistSection,
} from './pages/organizer/SalesSections';
import {
  CapacitySection, CheckInSection, MessagesSection, PromosSection, SettingsSection,
} from './pages/organizer/SimpleSections';
import './styles.css';
import './theme';
import { ToastProvider } from './toast';

function App() {
  const { user } = useAuth();
  if (!user) {
    return (
      <Routes>
        <Route path="/login" element={<AuthPage mode="login" />} />
        <Route path="/register" element={<AuthPage mode="register" />} />
        <Route path="/" element={<LandingPage />} />
        <Route path="*" element={<Navigate to="/login" />} />
      </Routes>
    );
  }
  return (
    <>
      <Navbar />
      <main className="mx-auto max-w-6xl px-4 py-8">
        <Routes>
          <Route path="/" element={<EventsPage />} />
          <Route path="/events/:id" element={<EventDetailPage />} />
          <Route path="/bookings" element={<MyBookingsPage />} />
          {user.role === 'admin' && (
            <>
              <Route path="/admin" element={<AdminPage />} />
              <Route path="/admin/events/:id" element={<OrganizerLayout />}>
                <Route index element={<DashboardSection />} />
                <Route path="reports" element={<ReportsSection />} />
                <Route path="settings" element={<SettingsSection />} />
                <Route path="homepage" element={<DesignerSection key="homepage" preview="homepage" />} />
                <Route path="ticket-design" element={<DesignerSection key="ticket" preview="ticket" />} />
                <Route path="orders" element={<OrdersSection key="orders" />} />
                <Route path="promos" element={<PromosSection />} />
                <Route path="attendees" element={<OrdersSection key="attendees" attendeesOnly />} />
                <Route path="check-in" element={<CheckInSection />} />
                <Route path="messages" element={<MessagesSection />} />
                <Route path="capacity" element={<CapacitySection />} />
                <Route path="tickets" element={<TicketsSection />} />
                <Route path="waitlist" element={<WaitlistSection />} />
                <Route path="questions" element={<QuestionsSection />} />
                <Route path="affiliates" element={<AffiliatesSection />} />
                <Route path="schedule" element={<ScheduleSection />} />
              </Route>
            </>
          )}
          <Route path="*" element={<Navigate to="/" />} />
        </Routes>
      </main>
    </>
  );
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <BrowserRouter>
      <AuthProvider>
        <ToastProvider>
          <App />
        </ToastProvider>
      </AuthProvider>
    </BrowserRouter>
  </StrictMode>,
);
