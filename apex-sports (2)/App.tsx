import React, { useEffect } from 'react';
import { BrowserRouter as Router, Routes, Route, useLocation, useNavigate } from 'react-router-dom';
import Navbar from './components/Navbar';
import Footer from './components/Footer';
import Home from './pages/Home';
import Strength from './pages/Strength';
import Mentorship from './pages/Mentorship';
import Goalkeeper from './pages/Goalkeeper';
import BookingPolicy from './pages/BookingPolicy';
import ApexPrivacy from './pages/ApexPrivacy';
import TermsOfService from './pages/TermsOfService';
import Contact from './pages/Contact';
import PaymentSuccess from './pages/PaymentSuccess';
import Services from './pages/Services';
import ApexLab from './pages/ApexLab';
import WelcomeAthlete from './pages/WelcomeAthlete';

import { DataProvider, useData } from './context/DataContext';
import AdminUpload from './pages/Admin/AdminUpload';
import AthleteDashboard from './pages/Portal/AthleteDashboard';
import TeamDashboard from './pages/Portal/TeamDashboard';
import CoachDashboard from './pages/Portal/CoachDashboard';
import PortalLogin from './pages/Portal/PortalLogin';
import ErrorBoundary from './components/ErrorBoundary';
import { AdminDashboard } from './pages/Portal/AdminDashboard';
import { ApexAgent } from './components/ApexAI/ApexAgent';
import PrgPortal from './pages/PrgPortal';
import Privacy from './pages/Privacy';
import UpdatePassword from './pages/UpdatePassword';
import {
  supabase,
  isSupabaseConfigured,
  AthleteProfile,
  getPostAuthDestination,
  PENDING_ACCESS_CODE_STORAGE_KEY,
} from './lib/supabase';
import { profileNeedsPopiaConsent } from './components/PopiaConsentFields';

// Wrapper to handle scroll to top on route change
const ScrollToTop = () => {
  const { pathname } = useLocation();

  React.useEffect(() => {
    window.scrollTo(0, 0);
  }, [pathname]);

  return null;
};

// Fallback handler if Supabase OAuth redirects to Site URL (/) instead of /portal
const OAuthCallbackRouter: React.FC = () => {
  const location = useLocation();
  const navigate = useNavigate();
  const { upsertSupabasePrgAthlete } = useData();

  useEffect(() => {
    if (!isSupabaseConfigured || location.pathname !== '/') return;

    const searchParams = new URLSearchParams(location.search);
    const hashParams = new URLSearchParams(location.hash.replace(/^#/, ''));
    const isRecoveryCallback = hashParams.get('type') === 'recovery';
    const hasOAuthCallback =
      isRecoveryCallback ||
      searchParams.has('code') ||
      hashParams.has('access_token') ||
      hashParams.get('type') === 'signup' ||
      hashParams.get('type') === 'magiclink';

    if (!hasOAuthCallback) return;

    if (isRecoveryCallback) {
      navigate(`/update-password${location.hash}`, { replace: true });
      return;
    }

    let active = true;

    const routeUser = async (userId: string) => {
      try {
        // If a Google OAuth user entered an optional Access/Club Code before redirecting, let /portal validate & persist it
        let hasPendingCode = false;
        try {
          hasPendingCode = Boolean(sessionStorage.getItem(PENDING_ACCESS_CODE_STORAGE_KEY)?.trim());
        } catch {
          hasPendingCode = false;
        }
        if (hasPendingCode) {
          navigate('/portal', { replace: true });
          return;
        }

        const { data } = await supabase
          .from('profiles')
          .select('*')
          .eq('id', userId)
          .maybeSingle();

        if (!active) return;

        if (!data) {
          navigate('/portal', { replace: true });
          return;
        }

        const loadedProfile = data as AthleteProfile;
        if (profileNeedsPopiaConsent(loadedProfile)) {
          navigate('/portal', { replace: true });
          return;
        }

        upsertSupabasePrgAthlete(loadedProfile);
        const destination = getPostAuthDestination(loadedProfile, {
          signedInFromPrg: false,
        });
        navigate(destination, { replace: true });
      } catch (err) {
        console.error('OAuth callback routing failed:', err);
        if (active) navigate('/portal', { replace: true });
      }
    };

    supabase.auth.getSession().then(({ data: { session } }) => {
      if (session?.user && active) {
        routeUser(session.user.id);
      }
    });

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((event, session) => {
      if ((event === 'SIGNED_IN' || event === 'INITIAL_SESSION') && session?.user && active) {
        routeUser(session.user.id);
      }
    });

    return () => {
      active = false;
      subscription.unsubscribe();
    };
  }, [location.pathname, location.search, location.hash, navigate, upsertSupabasePrgAthlete]);

  return null;
};

const InnerLayout: React.FC = () => {
  const location = useLocation();
  // Hide Navbar/Footer on Dashboard routes (e.g. /portal/123, /portal/team) and the PRG HP Camp Portal (/prg)
  const isDashboard =
    /^\/portal\/.+/.test(location.pathname) ||
    location.pathname === '/coach' ||
    location.pathname.startsWith('/coach/');
  const isPrgPortal = location.pathname === '/prg' || location.pathname.startsWith('/prg/');
  const isMinimalUtility =
    location.pathname === '/privacy' || location.pathname === '/update-password';
  const hideChrome = isDashboard || isPrgPortal || isMinimalUtility;

  return (
    <div className="flex flex-col min-h-screen bg-transparent text-white font-sans antialiased selection:bg-white selection:text-black">
      <OAuthCallbackRouter />
      {!hideChrome && <Navbar />}
      <main className="flex-grow">
        <Routes>
          <Route path="/" element={<Home />} />
          <Route path="/strength" element={<Strength />} />
          <Route path="/mentorship" element={<Mentorship />} />
          <Route path="/goalkeeper" element={<Goalkeeper />} />
          <Route path="/apex-lab" element={<ApexLab />} />
          <Route path="/booking-policy" element={<BookingPolicy />} />
          <Route path="/privacy-policy" element={<ApexPrivacy />} />
          <Route path="/privacy" element={<Privacy />} />
          <Route path="/terms" element={<TermsOfService />} />
          <Route path="/contact" element={<Contact />} />
          <Route path="/services" element={<Services />} />
          <Route path="/welcome-athlete" element={<WelcomeAthlete />} />
          <Route path="/payment-success" element={<PaymentSuccess />} />


          <Route path="/prg" element={<ErrorBoundary><PrgPortal /></ErrorBoundary>} />
          <Route path="/login" element={<PortalLogin />} />
          <Route path="/portal" element={<PortalLogin />} />
          <Route path="/coach" element={<ErrorBoundary><CoachDashboard /></ErrorBoundary>} />
          <Route path="/update-password" element={<UpdatePassword />} />
          <Route path="/portal/team" element={<ErrorBoundary><TeamDashboard /></ErrorBoundary>} />
          <Route path="/portal/:athleteId" element={<ErrorBoundary><AthleteDashboard /></ErrorBoundary>} />
          <Route path="/admin-upload" element={<AdminUpload />} />
          <Route path="/admin" element={<AdminDashboard />} />
        </Routes>
      </main>
      {!hideChrome && <Footer />}
      {!isPrgPortal && !isMinimalUtility && <ApexAgent />}
    </div>
  );
};

const App: React.FC = () => {
  return (
    <DataProvider>
      <Router>
        <ScrollToTop />
        <InnerLayout />
      </Router>
    </DataProvider>
  );
};

export default App;