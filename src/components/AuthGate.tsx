import { useState, type FormEvent } from 'react';
import { Lock, UserCheck } from 'lucide-react';
import { setMemoryToken, setupStorekeeper, signInUser } from '../lib/api.ts';
import { HOTEL_LOGO_URL, HOTEL_NAME } from '../lib/branding.ts';
import type { AuthStatusResponse, AuthUser } from '../types.ts';

interface AuthGateProps {
  status: AuthStatusResponse;
  onAuthenticated: (user: AuthUser) => void;
}

export function AuthGate({ status, onAuthenticated }: AuthGateProps) {
  const [displayName, setDisplayName] = useState('Executive Housekeeper');
  const [username, setUsername] = useState('storekeeper');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [logoError, setLogoError] = useState(false);

  const isSetup = status.needsSetup;

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);

    if (isSetup) {
      if (password.length < 4) {
        setError('Please choose a password or PIN with at least 4 characters.');
        return;
      }
      if (password !== confirmPassword) {
        setError('Passwords do not match.');
        return;
      }
      setSubmitting(true);
      try {
        const res = await setupStorekeeper({ displayName, username, password });
        setMemoryToken(res.token);
        onAuthenticated(res.user);
      } catch (err: unknown) {
        setError(err instanceof Error ? err.message : 'Unable to complete setup.');
      } finally {
        setSubmitting(false);
      }
      return;
    }

    setSubmitting(true);
    try {
      const res = await signInUser({ username, password });
      setMemoryToken(res.token);
      onAuthenticated(res.user);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Sign-in failed.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col justify-center px-4 py-10">
      <div className="w-full max-w-md mx-auto">
        <div className="mb-8 text-center">
          {!logoError ? (
            <div className="inline-flex items-center justify-center w-24 h-24 rounded-2xl bg-white border border-slate-200 p-2 shadow-xs mb-4 overflow-hidden">
              <img
                src={HOTEL_LOGO_URL}
                alt={`${HOTEL_NAME} logo`}
                referrerPolicy="no-referrer"
                onError={() => setLogoError(true)}
                className="w-full h-full object-contain"
              />
            </div>
          ) : (
            <div className="inline-flex items-center justify-center w-16 h-16 rounded-2xl bg-[#0B1F3A] text-white font-display font-bold text-2xl mb-4">
              V
            </div>
          )}
          <h1 className="text-2xl font-bold tracking-tight text-[#0B1F3A] text-balance">
            {HOTEL_NAME}
          </h1>
          <p className="mt-1 text-sm font-medium text-slate-700">
            Housekeeping Store Management
          </p>
          <p className="mt-1.5 text-xs text-slate-500">
            {isSetup
              ? 'Create the primary storekeeper account to secure your hotel inventory records.'
              : 'Sign in to access weekly stock counts, master catalog, and reports.'}
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-2xl p-6 sm:p-8 shadow-sm">
          <div className="flex items-center gap-2.5 pb-4 mb-5 border-b border-slate-100">
            {isSetup ? (
              <UserCheck className="w-4 h-4 text-[#0B1F3A]" />
            ) : (
              <Lock className="w-4 h-4 text-[#0B1F3A]" />
            )}
            <h2 className="text-base font-semibold text-slate-900">
              {isSetup ? 'First-Run Storekeeper Setup' : 'Storekeeper Sign In'}
            </h2>
          </div>

          {error && (
            <div
              role="alert"
              className="mb-5 px-3.5 py-2.5 rounded-lg border border-red-200 bg-red-50 text-xs font-medium text-red-800"
            >
              {error}
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            {isSetup && (
              <div>
                <label
                  htmlFor="auth-display-name"
                  className="block text-xs font-medium text-slate-700 mb-1.5"
                >
                  Full Name / Role Title
                </label>
                <input
                  id="auth-display-name"
                  type="text"
                  required
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  placeholder="e.g. Executive Housekeeper"
                  className="w-full min-h-[44px] px-3.5 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0B1F3A]/20 focus:border-[#0B1F3A]"
                />
              </div>
            )}

            <div>
              <label
                htmlFor="auth-username"
                className="block text-xs font-medium text-slate-700 mb-1.5"
              >
                {status.envPasscodeActive ? 'Staff Name or Username' : 'Username'}
              </label>
              <input
                id="auth-username"
                type="text"
                required
                autoComplete="username"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                placeholder="storekeeper"
                className="w-full min-h-[44px] px-3.5 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0B1F3A]/20 focus:border-[#0B1F3A]"
              />
            </div>

            <div>
              <label
                htmlFor="auth-password"
                className="block text-xs font-medium text-slate-700 mb-1.5"
              >
                {status.envPasscodeActive ? 'Store Access Passcode' : 'Password / PIN'}
              </label>
              <input
                id="auth-password"
                type="password"
                required
                autoComplete={isSetup ? 'new-password' : 'current-password'}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder={isSetup ? 'Create password (min 4 chars)' : 'Enter password'}
                className="w-full min-h-[44px] px-3.5 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0B1F3A]/20 focus:border-[#0B1F3A]"
              />
            </div>

            {isSetup && (
              <div>
                <label
                  htmlFor="auth-confirm-password"
                  className="block text-xs font-medium text-slate-700 mb-1.5"
                >
                  Confirm Password
                </label>
                <input
                  id="auth-confirm-password"
                  type="password"
                  required
                  autoComplete="new-password"
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="Re-enter password"
                  className="w-full min-h-[44px] px-3.5 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0B1F3A]/20 focus:border-[#0B1F3A]"
                />
              </div>
            )}

            <button
              type="submit"
              disabled={submitting}
              className="w-full min-h-[48px] mt-2 px-4 py-2.5 text-sm font-semibold text-white bg-[#0B1F3A] hover:bg-[#13315C] disabled:opacity-60 rounded-lg transition-colors cursor-pointer"
            >
              {submitting
                ? 'Verifying...'
                : isSetup
                  ? 'Save Account & Open Store'
                  : 'Sign In'}
            </button>
          </form>
        </div>

        <p className="mt-6 text-center text-xs text-slate-500">
          49 hotel catalog items pre-configured · Persistent server storage
        </p>
      </div>
    </div>
  );
}
