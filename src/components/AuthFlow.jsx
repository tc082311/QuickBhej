import { useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Bike,
  Lock,
  ShieldCheck,
  User,
  Home,
  Phone,
  Package,
  CheckCircle2,
  MessageSquare,
} from 'lucide-react';
import { supabase } from '../lib/supabase';
import '../styles/webAuth.css';

const onlyDigits = (val) => String(val ?? '').replace(/\D/g, '');
const generateOtpCode = () => String(Math.floor(1000 + Math.random() * 9000));

export default function AuthFlow({ onBackToSplash, onSuccess }) {
  const [mode, setMode] = useState('register'); // 'register' | 'login'
  const [selectedRole, setSelectedRole] = useState('customer'); // 'customer' | 'rider'
  const [fullName, setFullName] = useState('');
  const [address, setAddress] = useState('');
  const [phone, setPhone] = useState('');

  const [generatedOtp, setGeneratedOtp] = useState('');
  const [otpSentTo, setOtpSentTo] = useState('');
  const [otpDigits, setOtpDigits] = useState(['', '', '', '']);
  const [secondsLeft, setSecondsLeft] = useState(0);
  const [otpVerified, setOtpVerified] = useState(false);

  const [statusMessage, setStatusMessage] = useState('');
  const [errorMsg, setErrorMsg] = useState('');
  const [loading, setLoading] = useState(false);

  const inputRefs = useRef([]);

  useEffect(() => {
    if (secondsLeft <= 0) return;
    const timer = setInterval(() => {
      setSecondsLeft((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => clearInterval(timer);
  }, [secondsLeft]);

  const resetOtpState = () => {
    setGeneratedOtp('');
    setOtpSentTo('');
    setOtpDigits(['', '', '', '']);
    setSecondsLeft(0);
    setOtpVerified(false);
    setStatusMessage('');
  };

  const handlePhoneChange = (e) => {
    const digits = onlyDigits(e.target.value).slice(0, 10);
    setPhone(digits);
    if (otpSentTo && otpSentTo !== digits) {
      resetOtpState();
    }
    setErrorMsg('');
  };

  const handleSendOrResendOtp = () => {
    if (phone.length !== 10) {
      setErrorMsg('Pehle valid 10-digit mobile number enter karein.');
      return;
    }

    const freshCode = generateOtpCode();
    setGeneratedOtp(freshCode);
    setOtpSentTo(phone);
    setOtpDigits(['', '', '', '']);
    setOtpVerified(false);
    setSecondsLeft(45);
    setErrorMsg('');
    setStatusMessage(`OTP sent to +91 ${phone}`);

    setTimeout(() => {
      inputRefs.current[0]?.focus();
    }, 50);
  };

  const handleOtpChange = (index, value) => {
    const digits = onlyDigits(value);

    if (digits.length > 1) {
      const next = [...otpDigits];
      for (let i = 0; i < 4; i++) {
        next[i] = digits[i] || '';
      }
      setOtpDigits(next);
      setErrorMsg('');
      const focusIdx = Math.min(digits.length - 1, 3);
      inputRefs.current[focusIdx]?.focus();
      return;
    }

    const singleDigit = digits.slice(-1);
    const next = [...otpDigits];
    next[index] = singleDigit;
    setOtpDigits(next);
    setErrorMsg('');

    if (singleDigit && index < 3) {
      inputRefs.current[index + 1]?.focus();
    }
  };

  const handleOtpKeyDown = (index, e) => {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.key.length === 1 && !/[0-9]/.test(e.key)) {
      e.preventDefault();
      return;
    }

    if (e.key === 'Backspace' && !otpDigits[index] && index > 0) {
      inputRefs.current[index - 1]?.focus();
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    const enteredCode = otpDigits.join('');

    if (mode === 'register' && !fullName.trim()) {
      setErrorMsg('Please enter your full name.');
      return;
    }
    if (mode === 'register' && !address.trim()) {
      setErrorMsg(
        selectedRole === 'rider'
          ? 'Please enter your base zone / city.'
          : 'Please enter your pickup address.'
      );
      return;
    }
    if (phone.length !== 10) {
      setErrorMsg('Please enter a valid 10-digit phone number.');
      return;
    }
    if (!generatedOtp || otpSentTo !== phone) {
      setErrorMsg('Pehle "Send OTP" par click karke OTP mangwayein.');
      return;
    }
    if (secondsLeft <= 0) {
      setErrorMsg('OTP expire ho gaya hai. Kripya "Resend" par click karein.');
      return;
    }
    if (!/^\d{4}$/.test(enteredCode)) {
      setErrorMsg('4-digit OTP poora enter karein.');
      return;
    }
    if (enteredCode !== generatedOtp) {
      setErrorMsg('Galat OTP! Kripya sahi 4-digit OTP enter karein.');
      return;
    }

    setErrorMsg('');
    setOtpVerified(true);
    setLoading(true);
    const formattedPhone = `+91 ${phone}`;

    try {
      const { data: existingProfile, error: lookupError } = await supabase
        .from('profiles')
        .select('*')
        .eq('phone', formattedPhone)
        .maybeSingle();

      if (lookupError) throw lookupError;

      if (mode === 'register') {
        if (existingProfile) {
          const registeredRole = existingProfile.role === 'rider' ? 'Rider' : 'Customer';
          setErrorMsg(
            `Yeh number pehle se ${registeredRole} ke roop me registered hai. Kripya Sign In tab use karein.`
          );
          setOtpVerified(false);
          return;
        }

        const trimmedName = fullName.trim();
        const trimmedAddress = address.trim();

        const { data, error } = await supabase
          .from('profiles')
          .insert({
            full_name: trimmedName,
            name: trimmedName,
            phone: formattedPhone,
            default_address: trimmedAddress,
            address: trimmedAddress,
            role: selectedRole,
          })
          .select()
          .single();

        if (error) throw error;

        onSuccess({
          id: data.id,
          name: data.full_name || data.name || trimmedName,
          address: data.default_address || data.address || trimmedAddress,
          phone: data.phone,
          role: data.role || selectedRole,
          mode: 'register',
        });
      } else {
        if (!existingProfile) {
          setErrorMsg('Is number se koi account nahi mila. Pehle Create Account karein.');
          setOtpVerified(false);
          return;
        }

        const dbRole = existingProfile.role || 'customer';
        if (dbRole !== selectedRole) {
          const actualRoleLabel = dbRole === 'rider' ? 'Rider' : 'Customer';
          setErrorMsg(
            `Yeh number ${actualRoleLabel} account hai. Kripya "${actualRoleLabel}" select karke Sign In karein.`
          );
          setOtpVerified(false);
          return;
        }

        onSuccess({
          id: existingProfile.id,
          name: existingProfile.full_name || existingProfile.name || 'User',
          address: existingProfile.default_address || existingProfile.address || '',
          phone: existingProfile.phone,
          role: dbRole,
          mode: 'login',
        });
      }
    } catch (err) {
      setErrorMsg(err?.message || 'Database error. Supabase settings check karein.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="auth-page">
      <header className="auth-container auth-topbar">
        <button type="button" onClick={onBackToSplash} className="auth-back-btn">
          <ArrowLeft size={15} />
          <span>Back</span>
        </button>

        <span className="auth-step-badge">
          {mode === 'register'
            ? `Register as ${selectedRole === 'rider' ? 'Rider' : 'Customer'}`
            : `Sign In as ${selectedRole === 'rider' ? 'Rider' : 'Customer'}`}
        </span>
      </header>

      <main className="auth-container auth-grid">
        <aside className="auth-side-panel">
          <div>
            <div className="auth-side-logo">
              <Package size={24} />
            </div>
            <h2 className="auth-side-title">
              Send parcels across town with <span>zero friction.</span>
            </h2>
            <p className="auth-side-copy">
              Verify your phone number once to book instant pickups, share a 4-digit delivery PIN,
              and track every step on the web.
            </p>
          </div>

          <div className="auth-side-list">
            <div className="auth-side-item">
              <CheckCircle2 size={17} color="#34d399" />
              <span>Instant mobile OTP &amp; role-locked account</span>
            </div>
            <div className="auth-side-item">
              <CheckCircle2 size={17} color="#34d399" />
              <span>Saved pickup address or rider zone</span>
            </div>
            <div className="auth-side-item">
              <CheckCircle2 size={17} color="#34d399" />
              <span>Upfront fare &amp; real-time status timeline</span>
            </div>
          </div>
        </aside>

        <section className="auth-card">
          <div className="auth-mode-switch">
            <button
              type="button"
              onClick={() => {
                setMode('register');
                setErrorMsg('');
                resetOtpState();
              }}
              className={`auth-tab-btn ${mode === 'register' ? 'active' : ''}`}
            >
              Create Account
            </button>
            <button
              type="button"
              onClick={() => {
                setMode('login');
                setErrorMsg('');
                resetOtpState();
              }}
              className={`auth-tab-btn ${mode === 'login' ? 'active' : ''}`}
            >
              Sign In
            </button>
          </div>

          {mode === 'register' ? (
            <>
              <h1 className="auth-heading">Create your account</h1>
              <p className="auth-sub">
                Choose your role below — your account stays locked to that panel.
              </p>
            </>
          ) : (
            <div style={{ textAlign: 'center' }}>
              <div className="auth-shield-wrap">
                <ShieldCheck size={30} />
              </div>
              <h1 className="auth-heading">Welcome back</h1>
              <p className="auth-sub">
                Select your registered role and verify via OTP to continue.
              </p>
            </div>
          )}

          {/* Role Selection: Customer vs Rider */}
          <div style={{ marginBottom: '14px' }}>
            <label className="auth-label" style={{ display: 'block', marginBottom: '6px' }}>
              {mode === 'register' ? 'Register As' : 'Sign In As'}
            </label>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px' }}>
              <button
                type="button"
                onClick={() => {
                  setSelectedRole('customer');
                  setErrorMsg('');
                }}
                style={{
                  padding: '11px 12px',
                  borderRadius: '12px',
                  border:
                    selectedRole === 'customer'
                      ? '2px solid #059669'
                      : '1px solid #cbd5e1',
                  backgroundColor: selectedRole === 'customer' ? '#ecfdf5' : '#ffffff',
                  color: '#0f172a',
                  cursor: 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: '8px',
                  fontWeight: 700,
                  fontSize: '13px',
                }}
              >
                <Package size={16} color="#059669" />
                <span>Customer</span>
                {selectedRole === 'customer' && <CheckCircle2 size={14} color="#059669" />}
              </button>

              <button
                type="button"
                onClick={() => {
                  setSelectedRole('rider');
                  setErrorMsg('');
                }}
                style={{
                  padding: '11px 12px',
                  borderRadius: '12px',
                  border:
                    selectedRole === 'rider'
                      ? '2px solid #0f172a'
                      : '1px solid #cbd5e1',
                  backgroundColor: selectedRole === 'rider' ? '#f1f5f9' : '#ffffff',
                  color: '#0f172a',
                  cursor: 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: '8px',
                  fontWeight: 700,
                  fontSize: '13px',
                }}
              >
                <Bike size={16} color="#0f172a" />
                <span>Rider</span>
                {selectedRole === 'rider' && <CheckCircle2 size={14} color="#0f172a" />}
              </button>
            </div>
          </div>

          <form onSubmit={handleSubmit}>
            {mode === 'register' && (
              <>
                <div className="auth-field">
                  <div className="auth-field-left">
                    <User size={18} className="auth-field-icon" />
                    <div style={{ width: '100%' }}>
                      <label htmlFor="qb-fullname" className="auth-label">
                        Full Name
                      </label>
                      <input
                        id="qb-fullname"
                        type="text"
                        value={fullName}
                        onChange={(e) => setFullName(e.target.value)}
                        placeholder="Enter your full name"
                        className="auth-input"
                      />
                    </div>
                  </div>
                </div>

                <div className="auth-field">
                  <div className="auth-field-left">
                    <Home size={18} className="auth-field-icon" />
                    <div style={{ width: '100%' }}>
                      <label htmlFor="qb-address" className="auth-label">
                        {selectedRole === 'rider' ? 'Base Zone / City' : 'Address'}
                      </label>
                      <input
                        id="qb-address"
                        type="text"
                        value={address}
                        onChange={(e) => setAddress(e.target.value)}
                        placeholder={
                          selectedRole === 'rider' ? 'Waghodia Road, Vadodara' : 'Area, city'
                        }
                        className="auth-input"
                      />
                    </div>
                  </div>
                </div>
              </>
            )}

            <div className="auth-field">
              <div className="auth-field-left">
                <Phone size={18} className="auth-field-icon" />
                <div style={{ width: '100%' }}>
                  <label htmlFor="qb-phone" className="auth-label">
                    Phone Number (Numbers Only)
                  </label>
                  <input
                    id="qb-phone"
                    type="text"
                    inputMode="numeric"
                    pattern="[0-9]*"
                    maxLength={10}
                    value={phone}
                    onChange={handlePhoneChange}
                    onKeyDown={(e) => {
                      if (e.ctrlKey || e.metaKey || e.altKey) return;
                      if (e.key.length === 1 && !/[0-9]/.test(e.key)) {
                        e.preventDefault();
                      }
                    }}
                    placeholder="9876543210"
                    className="auth-input"
                  />
                </div>
              </div>

              {otpVerified ? (
                <span className="auth-verified-tag">Verified</span>
              ) : (
                <button
                  type="button"
                  onClick={handleSendOrResendOtp}
                  className="auth-inline-action"
                >
                  {generatedOtp ? 'Resend OTP' : 'Send OTP'}
                </button>
              )}
            </div>

            {generatedOtp && (
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: '10px',
                  backgroundColor: '#ecfdf5',
                  border: '1px solid #a7f3d0',
                  borderRadius: '12px',
                  padding: '10px 14px',
                  marginBottom: '12px',
                  fontSize: '12px',
                  color: '#065f46',
                }}
              >
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: '8px' }}>
                  <MessageSquare size={15} />
                  <span>
                    QuickBhej SMS (+91 {otpSentTo}): Your OTP is{' '}
                    <strong style={{ fontSize: '14px', letterSpacing: '0.12em' }}>
                      {generatedOtp}
                    </strong>
                  </span>
                </span>
                <span style={{ fontWeight: 700, whiteSpace: 'nowrap' }}>
                  {secondsLeft > 0 ? `00:${String(secondsLeft).padStart(2, '0')}` : 'Expired'}
                </span>
              </div>
            )}

            <div className="auth-otp-header">
              <span className="auth-otp-title">
                {mode === 'register' ? 'Verify phone number' : 'Enter 4-digit OTP'}
              </span>
              <button
                type="button"
                onClick={handleSendOrResendOtp}
                className="auth-inline-action"
              >
                Resend
              </button>
            </div>

            <div className="auth-otp-meta">
              {statusMessage || 'Click "Send OTP" to receive a 4-digit verification code'}
            </div>

            <div className="auth-otp-grid">
              {otpDigits.map((digit, idx) => (
                <input
                  key={idx}
                  ref={(el) => {
                    inputRefs.current[idx] = el;
                  }}
                  type="text"
                  inputMode="numeric"
                  pattern="[0-9]*"
                  maxLength={1}
                  disabled={!generatedOtp}
                  value={digit}
                  onChange={(e) => handleOtpChange(idx, e.target.value)}
                  onKeyDown={(e) => handleOtpKeyDown(idx, e)}
                  aria-label={`OTP digit ${idx + 1}`}
                  className="auth-otp-box"
                />
              ))}
            </div>

            {errorMsg && <div className="auth-error">{errorMsg}</div>}

            <button type="submit" disabled={loading} className="auth-submit-btn">
              {mode === 'register' ? (
                <>
                  <span>
                    {loading
                      ? 'Creating account...'
                      : `Create ${selectedRole === 'rider' ? 'Rider' : 'Customer'} account`}
                  </span>
                  <ArrowRight size={18} />
                </>
              ) : (
                <>
                  <span>
                    {loading
                      ? 'Signing in...'
                      : `Login as ${selectedRole === 'rider' ? 'Rider' : 'Customer'}`}
                  </span>
                  <Lock size={16} />
                </>
              )}
            </button>
          </form>

          {mode === 'register' ? (
            <div className="auth-switch-row">
              Already have an account?{' '}
              <button
                type="button"
                onClick={() => {
                  setMode('login');
                  setErrorMsg('');
                  resetOtpState();
                }}
                className="auth-switch-link"
              >
                Sign in
              </button>
            </div>
          ) : (
            <div className="auth-security-note">
              <ShieldCheck size={14} />
              <span>Your details are encrypted and secure</span>
            </div>
          )}
        </section>
      </main>

      <footer className="auth-container auth-footer">
        By continuing, you agree to our Terms &amp; Privacy Policy.
      </footer>
    </div>
  );
}