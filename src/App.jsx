import { useEffect, useState } from 'react';
import { LogOut, ShieldCheck, Smartphone } from 'lucide-react';
import SplashScreen from './components/SplashScreen';
import AuthFlow from './components/AuthFlow';
import CustomerWorkspace from './components/CustomerWorkspace';
import RiderWorkspace from './components/RiderWorkspace';
import AdminWorkspace from './components/AdminWorkspace';

const SESSION_STORAGE_KEY = 'quickbhej_user_profile_v1';
const OWNER_PHONE_DIGITS = '7697442987'; // Apna 10-digit owner number yahan rakhein

const loadSavedSession = () => {
  try {
    const raw = window.localStorage.getItem(SESSION_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (parsed && parsed.phone && parsed.role) {
      return parsed;
    }
    return null;
  } catch {
    return null;
  }
};

export default function App() {
  const [savedProfile] = useState(() => loadSavedSession());
  // 'splash' | 'auth' | 'workspace'
  const [step, setStep] = useState(() => (savedProfile ? 'workspace' : 'splash'));
  const [userProfile, setUserProfile] = useState(() => savedProfile);

  const phoneDigits = String(userProfile?.phone || '').replace(/\D/g, '').slice(-10);
  const isOwner = Boolean(OWNER_PHONE_DIGITS) && phoneDigits === OWNER_PHONE_DIGITS;
  const isRider = userProfile?.role === 'rider';

  // Owner opens directly into the separate Owner Portal ('owner' | 'app')
  const [portalMode, setPortalMode] = useState(() => {
    const savedDigits = String(savedProfile?.phone || '').replace(/\D/g, '').slice(-10);
    return Boolean(OWNER_PHONE_DIGITS) && savedDigits === OWNER_PHONE_DIGITS
      ? 'owner'
      : 'app';
  });

  useEffect(() => {
    try {
      if (userProfile && userProfile.phone && userProfile.role) {
        window.localStorage.setItem(SESSION_STORAGE_KEY, JSON.stringify(userProfile));
      } else {
        window.localStorage.removeItem(SESSION_STORAGE_KEY);
      }
    } catch {
      // Ignore storage quota or private-browsing errors
    }
  }, [userProfile]);

  const handleAuthSuccess = (profile) => {
    const nextDigits = String(profile?.phone || '').replace(/\D/g, '').slice(-10);
    const nextIsOwner = Boolean(OWNER_PHONE_DIGITS) && nextDigits === OWNER_PHONE_DIGITS;
    setUserProfile(profile);
    setPortalMode(nextIsOwner ? 'owner' : 'app');
    setStep('workspace');
  };

  const handleLogout = () => {
    setUserProfile(null);
    setPortalMode('app');
    try {
      window.localStorage.removeItem(SESSION_STORAGE_KEY);
    } catch {
      // Ignore storage errors
    }
    setStep('auth');
  };

  if (step === 'splash') {
    return <SplashScreen onFinish={() => setStep('auth')} />;
  }

  if (step === 'auth' || !userProfile) {
    return (
      <AuthFlow
        onBackToSplash={() => setStep('splash')}
        onSuccess={handleAuthSuccess}
      />
    );
  }

  const showSeparateOwnerPanel = isOwner && portalMode === 'owner';

  return (
    <div className="qb-page">
      <header className="qb-inner qb-header">
        <div className="qb-brand">
          <div>
            <div className="qb-brand-name">
              QuickBhej ·{' '}
              {showSeparateOwnerPanel
                ? 'Owner Control Panel'
                : isRider
                ? 'Rider Workspace'
                : 'Customer Workspace'}
            </div>
            <div className="qb-brand-tag">
              {showSeparateOwnerPanel ? 'Separate Admin View · ' : ''}
              {userProfile.name || (isRider ? 'Rider' : 'Customer')} ({userProfile.phone})
            </div>
          </div>
        </div>

        <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap' }}>
          {isOwner && (
            <button
              type="button"
              onClick={() =>
                setPortalMode((prev) => (prev === 'owner' ? 'app' : 'owner'))
              }
              className="qb-skip-btn"
            >
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
                {showSeparateOwnerPanel ? (
                  <>
                    <Smartphone size={14} />
                    <span>{isRider ? 'Rider App' : 'Customer App'}</span>
                  </>
                ) : (
                  <>
                    <ShieldCheck size={14} />
                    <span>Owner Panel</span>
                  </>
                )}
              </span>
            </button>
          )}

          <button type="button" onClick={handleLogout} className="qb-skip-btn">
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
              <LogOut size={14} />
              Logout
            </span>
          </button>
        </div>
      </header>

      <main style={{ paddingBottom: '40px' }}>
        {showSeparateOwnerPanel ? (
          <AdminWorkspace />
        ) : isRider ? (
          <RiderWorkspace
            key={userProfile.phone || 'rider'}
            userProfile={userProfile}
          />
        ) : (
          <CustomerWorkspace
            key={userProfile.phone || 'customer'}
            userProfile={userProfile}
          />
        )}
      </main>
    </div>
  );
}