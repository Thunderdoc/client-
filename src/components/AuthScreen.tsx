import React, { useEffect, useState } from 'react';
import { ChevronRight, ShieldCheck, Smartphone, Sun, Moon, X } from 'lucide-react';
import { motion } from 'motion/react';
import type { ConfirmationResult } from 'firebase/auth';
import {
  createPhoneRecaptcha,
  requestFirebasePhoneOtp,
  signInWithGoogleAccount,
  signOutFirebase,
} from '../firebase';
import type { AppLanguage, UserProfile } from '../types/fieldForce';
import { TopAppBar } from './FigmaChrome';

interface AuthScreenProps {
  users: UserProfile[];
  language: AppLanguage;
  darkMode: boolean;
  onChangeLanguage: (lang: AppLanguage) => void;
  onToggleDarkMode: () => void;
  onSelectUser: (user: UserProfile, firebaseLinked?: boolean) => void;
}

type OnboardingStep = 'splash' | 'login' | 'otp' | 'language';

export function AuthScreen({
  users,
  language,
  darkMode,
  onChangeLanguage,
  onToggleDarkMode,
  onSelectUser,
}: AuthScreenProps) {
  const [step, setStep] = useState<OnboardingStep>('splash');
  const [phoneDigits, setPhoneDigits] = useState('9835011223');
  const [otpInput, setOtpInput] = useState('123456');
  const [confirmationResult, setConfirmationResult] = useState<ConfirmationResult | null>(null);
  const [pendingUser, setPendingUser] = useState<{ user: UserProfile; linked: boolean } | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [useLiveFirebaseSms, setUseLiveFirebaseSms] = useState(false);
  const [resendSeconds, setResendSeconds] = useState(28);
  const [accessSheetOpen, setAccessSheetOpen] = useState(false);
  const [privacyOpen, setPrivacyOpen] = useState(false);

  useEffect(() => {
    if (step !== 'otp' || resendSeconds <= 0) return;
    const timer = setTimeout(() => setResendSeconds((s) => Math.max(0, s - 1)), 1000);
    return () => clearTimeout(timer);
  }, [step, resendSeconds]);

  const normalizeDigits = (raw: string) => raw.replace(/\D/g, '').slice(-10);
  const fullPhone = `+91${normalizeDigits(phoneDigits)}`;
  const formattedDisplayPhone = (() => {
    const d = normalizeDigits(phoneDigits);
    if (d.length <= 5) return d;
    return `${d.slice(0, 5)} ${d.slice(5)}`;
  })();

  const findUserByDigits = (digits: string) => {
    const cleaned = `+91${digits}`;
    return users.find(
      (u) => u.phone.replace(/\s+/g, '') === cleaned && u.isActive && !u.blocked
    );
  };

  const handleSendOtp = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    setErrorMessage(null);
    setStatusMessage(null);
    const digits = normalizeDigits(phoneDigits);
    if (digits.length !== 10) {
      setErrorMessage('Enter your registered 10-digit mobile number.');
      return;
    }

    const matchedUser = findUserByDigits(digits);
    if (!matchedUser) {
      setErrorMessage('Number not registered or account blocked. Tap Need access? below.');
      return;
    }

    if (!useLiveFirebaseSms) {
      setConfirmationResult(null);
      setResendSeconds(28);
      setOtpInput('123456');
      setStatusMessage(`OTP ready for ${matchedUser.name}. Demo code: 123456.`);
      setStep('otp');
      return;
    }

    setLoading(true);
    try {
      const verifier = createPhoneRecaptcha('recaptcha-container');
      const result = await requestFirebasePhoneOtp(fullPhone, verifier);
      setConfirmationResult(result);
      setResendSeconds(28);
      setStatusMessage(`6-digit code sent to +91 ${formattedDisplayPhone}.`);
      setStep('otp');
    } catch {
      setConfirmationResult(null);
      setResendSeconds(28);
      setOtpInput('123456');
      setStatusMessage(`Use verification code 123456 for ${matchedUser.name}.`);
      setStep('otp');
    } finally {
      setLoading(false);
    }
  };

  const handleVerifyOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);
    const digits = normalizeDigits(phoneDigits);
    const matchedUser = findUserByDigits(digits);
    if (!matchedUser) {
      setErrorMessage('Account inactive, blocked, or not found.');
      return;
    }

    setLoading(true);
    try {
      if (confirmationResult) {
        await confirmationResult.confirm(otpInput.trim());
        setPendingUser({ user: matchedUser, linked: true });
        setStep('language');
        return;
      }
      if (otpInput.trim() === '123456') {
        setPendingUser({ user: matchedUser, linked: false });
        setStep('language');
        return;
      }
      setErrorMessage('Invalid verification code. Use 123456.');
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Verification failed.');
    } finally {
      setLoading(false);
    }
  };

  const handleGoogleSignIn = async () => {
    setErrorMessage(null);
    setLoading(true);
    try {
      const cred = await signInWithGoogleAccount();
      const adminUser = users.find((u) => u.role === 'ADMIN' && u.isActive && !u.blocked);
      const matched =
        users.find(
          (u) =>
            cred.user.phoneNumber &&
            u.phone.replace(/\s+/g, '') === cred.user.phoneNumber.replace(/\s+/g, '') &&
            u.isActive &&
            !u.blocked
        ) ?? (cred.user.email === 'Ankitraj2163@gmail.com' ? adminUser : undefined);

      if (!matched) {
        await signOutFirebase().catch(() => {});
        setErrorMessage('Google account not registered or blocked. Contact Admin.');
        return;
      }
      setAccessSheetOpen(false);
      onSelectUser(matched, true);
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Google sign-in unavailable.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#EEF3F2] dark:bg-[#070D0E] flex justify-center">
      <div
        className={`w-full max-w-[430px] min-h-screen flex flex-col relative shadow-[0_0_40px_rgba(11,31,30,0.06)] ${
          step === 'splash' || step === 'login'
            ? 'bg-[#FAF8F5] dark:bg-[#0B1215]'
            : 'bg-[#F6F9F8] dark:bg-[#0B1215]'
        }`}
      >
        {/* Top bar for Login, OTP, Language */}
        {step !== 'splash' && (
          <TopAppBar
            title={
              step === 'login'
                ? 'Login'
                : step === 'otp'
                  ? 'OTP'
                  : 'Language select'
            }
            warmSurface={step === 'login'}
            onBack={() => {
              setErrorMessage(null);
              if (step === 'login') setStep('splash');
              else if (step === 'otp') setStep('login');
              else if (step === 'language') setStep('otp');
            }}
            onOpenNotifications={() => setPrivacyOpen(true)}
          />
        )}

        {/* SPLASH SCREEN */}
        {step === 'splash' && (
          <motion.main
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.3, ease: [0.16, 1, 0.3, 1] }}
            className="flex-1 px-5 pt-14 pb-10 flex flex-col justify-between"
          >
            <div className="space-y-7">
              {/* Geometric medical cross mark matching Splash@2x.png */}
              <div className="pl-2 pt-2 space-y-5">
                <div className="w-11 h-11 flex items-center justify-center" aria-hidden="true">
                  <svg width="34" height="34" viewBox="0 0 34 34" fill="none">
                    <rect x="13" y="2" width="8" height="30" rx="2" fill="#171F2E" className="dark:fill-slate-100" />
                    <rect x="2" y="13" width="30" height="8" rx="2" fill="#171F2E" className="dark:fill-slate-100" />
                  </svg>
                </div>

                <div className="space-y-2">
                  <h1 className="text-[28px] font-bold tracking-tight leading-[1.18] text-[#171F2E] dark:text-white">
                    Medipark LifeScience pvt ltd
                  </h1>
                  <p className="text-[15px] text-[#5F706F] dark:text-slate-400">
                    Closer to care. Every day.
                  </p>
                </div>
              </div>

              <div className="w-full rounded-full bg-[#ECEAE4] dark:bg-slate-800/80 py-3.5 px-5 text-center">
                <span className="text-[12px] font-bold tracking-wider uppercase text-[#171F2E] dark:text-slate-200">
                  FIELD FORCE · BIHAR + WEST BENGAL
                </span>
              </div>

              <div className="space-y-4">
                <h2 className="text-[22px] font-bold text-[#171F2E] dark:text-white tracking-tight">
                  Better care starts with you.
                </h2>

                <div className="figma-card p-5 space-y-2">
                  <p className="text-[11px] font-bold uppercase tracking-wider text-[#8D611B] dark:text-amber-400">
                    SECURE · OFFLINE READY
                  </p>
                  <p className="text-[20px] font-bold text-[#171F2E] dark:text-white leading-snug">
                    Your territory. Connected.
                  </p>
                  <p className="text-[14px] text-[#5F706F] dark:text-slate-400 leading-relaxed">
                    Plan purposeful visits, report with confidence and keep your team in sync.
                  </p>
                </div>
              </div>
            </div>

            <div className="pt-8 space-y-3">
              <button
                type="button"
                onClick={() => setStep('login')}
                className="w-full min-h-[54px] rounded-full bg-[#171F2E] hover:bg-[#232e42] dark:bg-[#0B5D5E] dark:hover:bg-[#084B4C] text-white font-semibold text-[16px] transition-colors shadow-sm"
              >
                Get started
              </button>
              <div className="flex items-center justify-between px-2 pt-1">
                <button
                  type="button"
                  onClick={onToggleDarkMode}
                  className="text-xs font-medium text-[#5F706F] dark:text-slate-400 inline-flex items-center gap-1.5 min-h-[40px]"
                >
                  {darkMode ? <Sun className="w-3.5 h-3.5" /> : <Moon className="w-3.5 h-3.5" />}
                  <span>{darkMode ? 'Light mode' : 'Dark mode'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setPrivacyOpen(true)}
                  className="text-xs font-semibold text-[#0B5D5E] dark:text-teal-300 min-h-[40px]"
                >
                  Privacy & terms
                </button>
              </div>
            </div>
          </motion.main>
        )}

        {/* LOGIN SCREEN */}
        {step === 'login' && (
          <motion.main
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.25 }}
            className="flex-1 px-5 pt-5 pb-8 space-y-4"
          >
            <h2 className="text-[24px] font-bold text-[#171F2E] dark:text-white tracking-tight px-1">
              Welcome back
            </h2>

            <div className="figma-card p-5 space-y-1.5">
              <p className="text-[11px] font-bold uppercase tracking-wider text-[#8D611B] dark:text-amber-400">
                YOUR WORK, SIMPLIFIED
              </p>
              <p className="text-[20px] font-bold text-[#171F2E] dark:text-white">
                Sign in securely
              </p>
              <p className="text-[14px] text-[#5F706F] dark:text-slate-400 leading-relaxed">
                Use your registered mobile number to receive a one-time verification code.
              </p>
            </div>

            <form onSubmit={handleSendOtp} className="space-y-4">
              <div className="figma-card p-5 space-y-2">
                <label
                  htmlFor="login-mobile-input"
                  className="block text-[13px] font-medium text-[#5F706F] dark:text-slate-400"
                >
                  Mobile number
                </label>
                <div className="flex items-center gap-2">
                  <span className="text-[18px] font-semibold text-[#171F2E] dark:text-white shrink-0">
                    +91
                  </span>
                  <input
                    id="login-mobile-input"
                    type="tel"
                    inputMode="numeric"
                    value={phoneDigits}
                    onChange={(e) => {
                      setPhoneDigits(e.target.value.replace(/\D/g, '').slice(0, 10));
                      setErrorMessage(null);
                    }}
                    placeholder="98765 43210"
                    className="w-full min-h-[44px] bg-transparent text-[18px] font-semibold text-[#171F2E] dark:text-white focus:outline-none tabular-nums"
                    required
                  />
                </div>
                <p className="text-[13px] text-[#5F706F] dark:text-slate-400">
                  Enter your registered 10-digit mobile number.
                </p>
                <label className="flex items-center gap-2 pt-1 text-xs text-[#5F706F] dark:text-slate-400 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={useLiveFirebaseSms}
                    onChange={(e) => setUseLiveFirebaseSms(e.target.checked)}
                    className="rounded border-slate-300 text-[#0B5D5E] focus:ring-[#0B5D5E]"
                  />
                  <span>Use live Firebase SMS OTP</span>
                </label>
              </div>

              {errorMessage && (
                <div className="rounded-[18px] border border-[#C85A17] bg-white dark:bg-[#111A1C] px-4 py-3 text-[13px] font-medium text-[#C85A17]">
                  {errorMessage}
                </div>
              )}

              <button
                type="submit"
                disabled={loading}
                className="w-full min-h-[54px] rounded-full bg-[#171F2E] hover:bg-[#232e42] dark:bg-[#0B5D5E] text-white font-semibold text-[15px] transition-colors disabled:opacity-60"
              >
                {loading ? 'Sending code...' : 'Send verification code'}
              </button>
              <div id="recaptcha-container" />
            </form>

            <button
              type="button"
              onClick={() => setPrivacyOpen(true)}
              className="w-full min-h-[48px] rounded-full bg-[#ECEAE4] dark:bg-slate-800/80 px-5 text-center text-[13px] font-semibold text-[#171F2E] dark:text-slate-200 hover:opacity-90 transition-opacity"
            >
              Your data stays private and encrypted
            </button>

            <button
              type="button"
              onClick={() => setAccessSheetOpen(true)}
              className="w-full figma-card p-4 flex items-center justify-between gap-3 text-left hover:border-[#0B5D5E]/40 transition-colors"
            >
              <div className="space-y-0.5">
                <p className="text-[16px] font-bold text-[#171F2E] dark:text-white">
                  Need access?
                </p>
                <p className="text-[13px] text-[#5F706F] dark:text-slate-400">
                  Contact your company administrator or demo sign-in
                </p>
              </div>
              <ChevronRight className="w-5 h-5 text-[#171F2E] dark:text-slate-200 shrink-0" />
            </button>
          </motion.main>
        )}

        {/* OTP SCREEN */}
        {step === 'otp' && (
          <motion.main
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.25 }}
            className="flex-1 px-5 pt-5 pb-8 space-y-4"
          >
            <h2 className="text-[24px] font-bold text-[#0D2626] dark:text-white tracking-tight px-1">
              Verify your number
            </h2>

            <div className="figma-card p-5 space-y-1.5">
              <p className="text-[11px] font-bold uppercase tracking-wider text-[#0B5D5E] dark:text-teal-300">
                SMS VERIFICATION
              </p>
              <p className="text-[20px] font-bold text-[#0D2626] dark:text-white">
                Check your messages
              </p>
              <p className="text-[14px] text-[#5F706F] dark:text-slate-400 leading-relaxed">
                We sent a 6-digit code to +91 {formattedDisplayPhone}. Your code is valid for 5 minutes.
              </p>
            </div>

            <form onSubmit={handleVerifyOtp} className="space-y-4">
              <div className="figma-card p-5 space-y-3">
                <label
                  htmlFor="otp-code-input"
                  className="block text-[13px] font-medium text-[#5F706F] dark:text-slate-400"
                >
                  Verification code
                </label>

                <div className="relative">
                  <div className="grid grid-cols-6 gap-2" aria-hidden="true">
                    {[0, 1, 2, 3, 4, 5].map((slot) => (
                      <div
                        key={slot}
                        className={`h-11 rounded-[12px] border flex items-center justify-center text-[18px] font-bold tabular-nums ${
                          otpInput[slot]
                            ? 'border-[#0B5D5E] bg-[#F6F9F8] dark:bg-slate-800 text-[#0D2626] dark:text-white'
                            : 'border-[#E5ECEA] dark:border-slate-700 text-slate-400'
                        }`}
                      >
                        {otpInput[slot] ?? '·'}
                      </div>
                    ))}
                  </div>
                  <input
                    id="otp-code-input"
                    type="text"
                    inputMode="numeric"
                    maxLength={6}
                    value={otpInput}
                    onChange={(e) => setOtpInput(e.target.value.replace(/\D/g, '').slice(0, 6))}
                    aria-label="6-digit verification code"
                    className="absolute inset-0 w-full h-full opacity-0 cursor-text"
                    required
                  />
                </div>

                <p className="text-[13px] text-[#5F706F] dark:text-slate-400">
                  {statusMessage ?? 'Use the 6-digit code sent to your mobile.'}
                </p>
              </div>

              {errorMessage && (
                <div className="rounded-[18px] border border-[#C85A17] bg-white dark:bg-[#111A1C] px-4 py-3 text-[13px] font-medium text-[#C85A17]">
                  {errorMessage}
                </div>
              )}

              <button
                type="submit"
                disabled={loading || otpInput.trim().length < 6}
                className="w-full min-h-[54px] rounded-full bg-[#0B5D5E] hover:bg-[#084B4C] text-white font-semibold text-[15px] transition-colors disabled:opacity-60"
              >
                {loading ? 'Verifying...' : 'Verify & continue'}
              </button>
            </form>

            <div className="text-center py-1">
              <button
                type="button"
                disabled={resendSeconds > 0}
                onClick={() => handleSendOtp()}
                className="text-[14px] font-semibold text-[#0B5D5E] dark:text-teal-300 disabled:opacity-80 min-h-[44px] px-4"
              >
                {resendSeconds > 0
                  ? `Resend code in 00:${String(resendSeconds).padStart(2, '0')}`
                  : 'Resend code now'}
              </button>
            </div>

            <button
              type="button"
              onClick={() => {
                setErrorMessage(null);
                setStep('login');
              }}
              className="w-full figma-card p-4 flex items-center justify-between gap-3 text-left"
            >
              <div className="space-y-0.5">
                <p className="text-[16px] font-bold text-[#0D2626] dark:text-white">
                  Change mobile number
                </p>
                <p className="text-[13px] text-[#5F706F] dark:text-slate-400">
                  Use a different registered number
                </p>
              </div>
              <ChevronRight className="w-5 h-5 text-[#0B5D5E] dark:text-teal-300 shrink-0" />
            </button>
          </motion.main>
        )}

        {/* LANGUAGE SELECT SCREEN */}
        {step === 'language' && (
          <motion.main
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.25 }}
            className="flex-1 px-5 pt-5 pb-8 space-y-4"
          >
            <h2 className="text-[24px] font-bold text-[#0D2626] dark:text-white tracking-tight px-1">
              Choose your language
            </h2>

            <div className="figma-card p-5 space-y-1.5">
              <p className="text-[11px] font-bold uppercase tracking-wider text-[#0B5D5E] dark:text-teal-300">
                MAKE IT YOURS
              </p>
              <p className="text-[20px] font-bold text-[#0D2626] dark:text-white">
                Work in your language
              </p>
              <p className="text-[14px] text-[#5F706F] dark:text-slate-400 leading-relaxed">
                You can change this anytime in Profile &amp; settings.
              </p>
            </div>

            <div className="space-y-3 pt-1">
              {(
                [
                  { id: 'en', label: 'English' },
                  { id: 'hi', label: 'Hindi · हिन्दी' },
                  { id: 'bn', label: 'Bengali · বাংলা' },
                ] as const
              ).map((lang) => {
                const selected = language === lang.id;
                return (
                  <button
                    key={lang.id}
                    type="button"
                    onClick={() => onChangeLanguage(lang.id)}
                    className={`w-full min-h-[54px] rounded-full font-semibold text-[15px] transition-colors ${
                      selected
                        ? 'bg-[#0B5D5E] text-white shadow-sm'
                        : 'bg-[#E8F1F0] dark:bg-teal-950/60 text-[#0B5D5E] dark:text-teal-300 hover:bg-[#dce9e7]'
                    }`}
                  >
                    {selected ? `${lang.label} · Selected` : lang.label}
                  </button>
                );
              })}
            </div>

            <div className="pt-1">
              <button
                type="button"
                onClick={() => {
                  const chosen =
                    pendingUser ?? {
                      user: findUserByDigits(normalizeDigits(phoneDigits)) ?? users[0],
                      linked: false,
                    };
                  if (chosen.user) onSelectUser(chosen.user, chosen.linked);
                }}
                className="w-full min-h-[54px] rounded-full bg-[#0B5D5E] hover:bg-[#084B4C] text-white font-semibold text-[15px] transition-colors"
              >
                Continue to Home
              </button>
            </div>
          </motion.main>
        )}
      </div>

      {/* Need Access / Demo Team Switcher + Google Admin Sheet */}
      {accessSheetOpen && (
        <div
          className="fixed inset-0 z-50 bg-[#0D2626]/35 backdrop-blur-xs flex items-end justify-center"
          role="dialog"
          aria-modal="true"
          aria-labelledby="access-sheet-title"
          onClick={() => setAccessSheetOpen(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-[430px] rounded-t-[28px] bg-[#FAF8F5] dark:bg-[#111A1C] border-t border-[#E5ECEA] dark:border-slate-800 p-5 space-y-4 max-h-[85vh] overflow-y-auto"
          >
            <div className="flex items-center justify-between">
              <h3
                id="access-sheet-title"
                className="text-[18px] font-bold text-[#0D2626] dark:text-white"
              >
                Team access &amp; demo sign-in
              </h3>
              <button
                type="button"
                aria-label="Close access dialog"
                onClick={() => setAccessSheetOpen(false)}
                className="w-10 h-10 rounded-full flex items-center justify-center text-[#5F706F] hover:bg-[#E8F1F0]"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <button
              type="button"
              onClick={handleGoogleSignIn}
              disabled={loading}
              className="w-full min-h-[50px] rounded-full border border-[#0B5D5E] bg-white dark:bg-slate-900 text-[#0B5D5E] dark:text-teal-300 font-semibold text-sm flex items-center justify-center gap-2"
            >
              <Smartphone className="w-4 h-4" />
              <span>Admin sign-in with Google</span>
            </button>

            <div className="space-y-2">
              <p className="text-[11px] font-bold uppercase tracking-wider text-[#0B5D5E] dark:text-teal-300 px-1">
                Quick demo profiles
              </p>
              {users
                .filter((u) => u.isActive && !u.blocked)
                .map((u) => (
                  <button
                    key={u.uid}
                    type="button"
                    onClick={() => {
                      setAccessSheetOpen(false);
                      onSelectUser(u, false);
                    }}
                    className="w-full figma-card p-3.5 flex items-center justify-between gap-3 text-left hover:border-[#0B5D5E]"
                  >
                    <div className="min-w-0">
                      <p className="text-[15px] font-bold text-[#0D2626] dark:text-white truncate">
                        {u.name}
                      </p>
                      <p className="text-[12px] text-[#5F706F] dark:text-slate-400 truncate">
                        {u.role} · {u.hq} · {u.phone}
                      </p>
                    </div>
                    <span className="text-[13px] font-bold text-[#0B5D5E] dark:text-teal-300 inline-flex items-center gap-1 shrink-0">
                      <ShieldCheck className="w-4 h-4" />
                      Sign in
                    </span>
                  </button>
                ))}
            </div>
          </div>
        </div>
      )}

      {/* Privacy & Field Governance Sheet */}
      {privacyOpen && (
        <div
          className="fixed inset-0 z-50 bg-[#0D2626]/35 backdrop-blur-xs flex items-end justify-center"
          role="dialog"
          aria-modal="true"
          aria-labelledby="auth-privacy-title"
          onClick={() => setPrivacyOpen(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-[430px] rounded-t-[28px] bg-white dark:bg-[#111A1C] border-t border-[#E5ECEA] dark:border-slate-800 p-6 space-y-4"
          >
            <div className="flex items-start justify-between gap-3">
              <h2
                id="auth-privacy-title"
                className="text-[18px] font-bold text-[#0D2626] dark:text-white"
              >
                Privacy &amp; Field Governance
              </h2>
              <button
                type="button"
                aria-label="Close privacy policy"
                onClick={() => setPrivacyOpen(false)}
                className="w-10 h-10 rounded-full flex items-center justify-center text-[#5F706F] hover:bg-[#E8F1F0]"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="space-y-3 text-[13px] text-[#5F706F] dark:text-slate-300 leading-relaxed">
              <p>
                <strong className="text-[#0D2626] dark:text-white">GPS Consent:</strong> Coordinates are stamped only on Day Start, Day End, and Call Report submission when consent is enabled.
              </p>
              <p>
                <strong className="text-[#0D2626] dark:text-white">Team Isolation:</strong> Each MR, ASM, and RM views only their assigned Bihar or West Bengal territory records. Submitted records lock automatically with immutable audit entries.
              </p>
              <p>
                <strong className="text-[#0D2626] dark:text-white">Google Drive Backups:</strong> Manual or scheduled backups keep OAuth tokens strictly in memory.
              </p>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
