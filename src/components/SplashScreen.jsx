import { useEffect } from 'react';
import { Package, ArrowRight, ShieldCheck, Zap, Clock } from 'lucide-react';
import '../styles/webSplash.css';

export default function SplashScreen({ onFinish }) {
  useEffect(() => {
    const timer = setTimeout(() => {
      onFinish();
    }, 4500);

    return () => clearTimeout(timer);
  }, [onFinish]);

  return (
    <div className="qb-page">
      <header className="qb-inner qb-header">
        <div className="qb-brand">
          <div className="qb-brand-icon">
            <Package size={22} />
          </div>
          <div>
            <div className="qb-brand-name">QuickBhej</div>
            <div className="qb-brand-tag">Move anything. Now.</div>
          </div>
        </div>

        <button type="button" onClick={onFinish} className="qb-skip-btn">
          Skip intro →
        </button>
      </header>

      <main className="qb-inner qb-hero">
        <div>
          <div className="qb-eyebrow">Instant. Secure. Simple.</div>
          <h1 className="qb-title">
            Pickup now.
            <br />
            <span className="qb-title-accent">Delivered next.</span>
          </h1>
          <p className="qb-subtitle">
            Instant parcel pickup &amp; delivery across your city with real-time progress updates,
            4-digit pickup PIN verification, and upfront fare estimates.
          </p>

          <div className="qb-actions">
            <button type="button" onClick={onFinish} className="qb-primary-btn">
              <span>Get started</span>
              <ArrowRight size={18} />
            </button>
            <span className="qb-hint">Opening customer workspace automatically...</span>
          </div>

          <div className="qb-features">
            <div className="qb-feature-card">
              <Zap size={16} color="#059669" />
              <span>Fast City Dispatch</span>
            </div>
            <div className="qb-feature-card">
              <ShieldCheck size={16} color="#059669" />
              <span>4-Digit PIN Safety</span>
            </div>
            <div className="qb-feature-card">
              <Clock size={16} color="#059669" />
              <span>Live Trip Status</span>
            </div>
          </div>
        </div>

        <div className="qb-visual">
          <div className="qb-ring-outer" />
          <div className="qb-ring-inner" />
          <div className="qb-lines">
            <span />
            <span />
            <span />
          </div>
          <div className="qb-cube-card">
            <Package size={48} />
          </div>
        </div>
      </main>

      <footer className="qb-inner qb-footer">
        By continuing, you agree to our Terms &amp; Privacy Policy.
      </footer>
    </div>
  );
}