import React, { useEffect, useState } from 'react';
import { AlertTriangle, BookOpen, Check, CheckCircle2, Copy, ExternalLink, LogIn, RefreshCw, ShieldCheck } from 'lucide-react';
import { initialConnectionPromise, isFirebaseConfigured, testConnection } from '../firebase/config';
import { DEFAULT_PRODUCT_IMAGES } from '../firebase/businessService';
import firestoreRulesText from '../../firestore.rules?raw';
import { PWAInstallButton } from './PWAInstallButton';

interface LoginScreenProps {
  onLogin: () => Promise<void>;
  onRetry?: () => Promise<void>;
  onLogout?: () => Promise<void>;
  signedInEmail?: string | null;
  error: string | null;
}

export const LoginScreen: React.FC<LoginScreenProps> = ({
  onLogin,
  onRetry,
  onLogout,
  signedInEmail,
  error,
}) => {
  const [signingIn, setSigningIn] = useState(false);
  const [showSetupGuide, setShowSetupGuide] = useState(false);
  const [dbStatus, setDbStatus] = useState<'checking' | 'connected' | 'offline'>('checking');
  const [copiedRules, setCopiedRules] = useState(false);

  const handleCopyRules = async () => {
    try {
      await navigator.clipboard.writeText(firestoreRulesText);
      setCopiedRules(true);
      setTimeout(() => setCopiedRules(false), 3000);
    } catch {
      setShowSetupGuide(true);
    }
  };

  const checkDb = async () => {
    setDbStatus('checking');
    const ok = await testConnection();
    setDbStatus(ok ? 'connected' : 'offline');
  };

  useEffect(() => {
    let active = true;
    initialConnectionPromise.then((ok) => {
      if (active) setDbStatus(ok ? 'connected' : 'offline');
    });
    return () => {
      active = false;
    };
  }, []);

  const handleLogin = async () => {
    setSigningIn(true);
    try {
      await onLogin();
    } finally {
      setSigningIn(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#FAF8F3] text-[#1E2421] flex flex-col">
      <header className="px-4 sm:px-6 py-4 border-b border-[#E6E0D4] bg-white flex items-center justify-between gap-3">
        <div className="font-display font-bold text-base sm:text-lg text-[#14452F] truncate">
          Sabbir Shop: Healthy Bites
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <PWAInstallButton variant="header" />
          <button
            onClick={() => setShowSetupGuide(!showSetupGuide)}
            className="inline-flex items-center gap-2 text-xs sm:text-sm font-medium text-[#5B645E] hover:text-[#14452F] min-h-[40px] px-2.5 sm:px-3 rounded-lg cursor-pointer"
          >
            <BookOpen className="w-4 h-4" />
            <span className="hidden sm:inline">Firebase সেটআপ গাইড</span>
            <span className="sm:hidden">সেটআপ গাইড</span>
          </button>
        </div>
      </header>

      <main className="flex-1 max-w-6xl w-full mx-auto px-4 sm:px-6 py-8 lg:py-14 grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
        <div className="lg:col-span-6 space-y-6">
          <p className="text-xs font-medium text-[#D96B27] tracking-wide">
            দৈনিক হিসাব · রেসিপি কস্টিং · ইনভেন্টরি · লাভ-ক্ষতি
          </p>
          <h1 className="text-3xl sm:text-4xl font-extrabold text-[#14452F] leading-tight text-balance">
            স্বাস্থ্যকর নাশতার ব্যবসার সম্পূর্ণ হিসাব ও আর্থিক ব্যবস্থাপনা
          </h1>
          <p className="text-base text-[#5B645E] leading-relaxed">
            সকালের Brown Sandwich, Chia Bowl ও Oats Bowl বিক্রির প্রতিটি টাকা, কাঁচামালের স্টক, রেসিপির খরচ, মূলধন এবং নগদ-বিকাশ-নগদ হিসাব রাখুন নির্ভুলভাবে।
          </p>

          {!isFirebaseConfigured ? (
            <div className="p-5 bg-white border border-amber-300 rounded-2xl space-y-3">
              <h2 className="font-bold text-[#D96B27]">Firebase কনফিগারেশন পাওয়া যায়নি</h2>
              <p className="text-sm text-[#5B645E]">
                এই অ্যাপ্লিকেশনটি রিয়েল-টাইম ডেটা সংরক্ষণের জন্য Firebase Firestore ব্যবহার করে। <code className="px-1.5 py-0.5 bg-[#FAF8F3] rounded">firebase-applet-config.json</code> ফাইলে আপনার প্রজেক্টের কনফিগারেশন যোগ করুন।
              </p>
            </div>
          ) : (
            <div className="space-y-4">
              {dbStatus === 'offline' && (
                <div className="p-4 rounded-xl bg-amber-50 border border-amber-300 text-xs text-amber-950 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-bold flex items-center gap-1.5 text-sm text-[#D96B27]">
                      <AlertTriangle className="w-4 h-4" /> Firestore ডেটাবেস সংযুক্ত নয়
                    </span>
                    <button
                      type="button"
                      onClick={checkDb}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white border border-amber-300 text-xs font-semibold cursor-pointer hover:bg-amber-100"
                    >
                      <RefreshCw className="w-3 h-3" /> পুনরায় যাচাই
                    </button>
                  </div>
                  <p>
                    আপনার <code className="px-1 bg-white rounded">sabbirshop-48179</code> প্রোজেক্টে Cloud Firestore API / Database এখনো চালু করা হয়নি। নিচের লিংকে গিয়ে <strong>Create database</strong> করুন এবং <code className="px-1 bg-white rounded">firestore.rules</code> Publish করুন:
                  </p>
                  <div className="flex flex-wrap gap-3 pt-1">
                    <a
                      href="https://console.firebase.google.com/project/sabbirshop-48179/firestore"
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 font-semibold text-[#14452F] underline"
                    >
                      Firestore Console খুলুন <ExternalLink className="w-3 h-3" />
                    </a>
                    <a
                      href="https://console.developers.google.com/apis/api/firestore.googleapis.com/overview?project=sabbirshop-48179"
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 font-semibold text-[#D96B27] underline"
                    >
                      Cloud Firestore API চালু করুন <ExternalLink className="w-3 h-3" />
                    </a>
                  </div>
                </div>
              )}

              {error && (
                <div className="p-4 rounded-xl bg-red-50 border border-red-200 text-sm text-red-800 space-y-2">
                  <p className="font-semibold">
                    {error.includes('the client is offline')
                      ? 'Firestore ডেটাবেস পাওয়া যায়নি (sabbirshop-48179 প্রোজেক্টে "(default)" Firestore Database এখনো তৈরি করা হয়নি)।'
                      : error.includes('Missing or insufficient permissions')
                      ? 'ডেটাবেস সংযুক্ত হয়েছে, কিন্তু sabbirshop-48179-এর Firestore Rules এখনো Publish করা হয়নি।'
                      : error}
                  </p>
                  {signedInEmail && (
                    <p className="text-xs text-red-700">
                      লগইনকৃত অ্যাকাউন্ট: {signedInEmail}
                    </p>
                  )}
                  {error.includes('Missing or insufficient permissions') && (
                    <div className="pt-1 flex flex-wrap items-center gap-2.5">
                      <button
                        type="button"
                        onClick={handleCopyRules}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#14452F] text-white text-xs font-semibold cursor-pointer hover:bg-[#0f3624]"
                      >
                        {copiedRules ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                        {copiedRules ? 'Rules কপি হয়েছে!' : 'firestore.rules কপি করুন'}
                      </button>
                      <a
                        href="https://console.firebase.google.com/project/sabbirshop-48179/firestore/rules"
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 text-xs font-semibold text-[#14452F] underline"
                      >
                        Firestore Rules ট্যাব খুলুন <ExternalLink className="w-3 h-3" />
                      </a>
                    </div>
                  )}
                </div>
              )}

              {signedInEmail && onRetry ? (
                <div className="flex flex-wrap items-center gap-3">
                  <button
                    onClick={async () => {
                      await checkDb();
                      await onRetry();
                    }}
                    className="inline-flex items-center justify-center gap-2 px-6 py-3.5 rounded-xl bg-[#14452F] text-white font-semibold text-base hover:bg-[#0f3624] transition-colors min-h-[48px] cursor-pointer"
                  >
                    <RefreshCw className="w-4 h-4" />
                    পুনরায় সংযোগ চেষ্টা করুন
                  </button>
                  {onLogout && (
                    <button
                      onClick={onLogout}
                      className="inline-flex items-center justify-center gap-2 px-4 py-3.5 rounded-xl border border-[#E6E0D4] bg-white text-[#5B645E] font-medium text-sm hover:text-[#1E2421] min-h-[48px] cursor-pointer"
                    >
                      লগআউট করুন
                    </button>
                  )}
                </div>
              ) : (
                <button
                  onClick={handleLogin}
                  disabled={signingIn}
                  className="w-full sm:w-auto inline-flex items-center justify-center gap-3 px-6 py-3.5 rounded-xl bg-[#14452F] text-white font-semibold text-base hover:bg-[#0f3624] transition-colors min-h-[48px] disabled:opacity-60 cursor-pointer"
                >
                  <LogIn className="w-5 h-5" />
                  {signingIn ? 'প্রবেশ করা হচ্ছে...' : 'Google অ্যাকাউন্ট দিয়ে লগইন করুন'}
                </button>
              )}

              <div className="flex items-center gap-2 text-xs text-[#5B645E]">
                <ShieldCheck className="w-4 h-4 text-[#14452F]" />
                <span>সকল আর্থিক তথ্য কেবল অনুমোদিত মালিকের অ্যাকাউন্টে সুরক্ষিত থাকে</span>
              </div>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-4 border-t border-[#E6E0D4]">
            <div>
              <p className="text-sm font-semibold text-[#1E2421]">অটো ইনভেন্টরি</p>
              <p className="text-xs text-[#5B645E] mt-0.5">বিক্রির সাথে কাঁচামাল সমন্বয়</p>
            </div>
            <div>
              <p className="text-sm font-semibold text-[#1E2421]">সঠিক কস্টিং</p>
              <p className="text-xs text-[#5B645E] mt-0.5">ইউনিট কনভার্সন ও মার্জিন</p>
            </div>
            <div>
              <p className="text-sm font-semibold text-[#1E2421]">১৪+ রিপোর্ট</p>
              <p className="text-xs text-[#5B645E] mt-0.5">লাভ-ক্ষতি, প্রিন্ট ও CSV</p>
            </div>
          </div>
        </div>

        <div className="lg:col-span-6 grid grid-cols-2 gap-4">
          <div className="col-span-2 bg-white border border-[#E6E0D4] rounded-2xl overflow-hidden">
            <img
              src={DEFAULT_PRODUCT_IMAGES.chia}
              alt="Chia Bowl - Sabbir Shop Healthy Bites"
              referrerPolicy="no-referrer"
              className="w-full h-52 object-cover"
            />
            <div className="p-4 flex items-center justify-between">
              <div>
                <p className="font-bold text-[#1E2421]">Chia Bowl</p>
                <p className="text-xs text-[#5B645E]">সতেজ ফল, চিয়া সিডস ও মধু</p>
              </div>
              <span className="font-mono-num font-bold text-[#14452F]">৳79</span>
            </div>
          </div>

          <div className="bg-white border border-[#E6E0D4] rounded-2xl overflow-hidden">
            <img
              src={DEFAULT_PRODUCT_IMAGES.sandwich}
              alt="Brown Sandwich"
              referrerPolicy="no-referrer"
              className="w-full h-36 object-cover"
            />
            <div className="p-3 flex items-center justify-between">
              <span className="text-sm font-semibold text-[#1E2421]">Brown Sandwich</span>
              <span className="font-mono-num text-sm font-bold text-[#14452F]">৳59</span>
            </div>
          </div>

          <div className="bg-white border border-[#E6E0D4] rounded-2xl overflow-hidden">
            <img
              src={DEFAULT_PRODUCT_IMAGES.oats}
              alt="Oats Bowl"
              referrerPolicy="no-referrer"
              className="w-full h-36 object-cover"
            />
            <div className="p-3 flex items-center justify-between">
              <span className="text-sm font-semibold text-[#1E2421]">Oats Bowl</span>
              <span className="font-mono-num text-sm font-bold text-[#14452F]">৳99</span>
            </div>
          </div>
        </div>
      </main>

      {showSetupGuide && (
        <section className="max-w-4xl w-full mx-auto px-4 sm:px-6 pb-12">
          <div className="bg-white border border-[#E6E0D4] rounded-2xl p-6 space-y-4">
            <h3 className="text-lg font-bold text-[#14452F]">Firebase সেটআপ নির্দেশিকা</h3>
            <ul className="space-y-2 text-sm text-[#5B645E]">
              <li className="flex items-start gap-2">
                <CheckCircle2 className="w-4 h-4 text-[#14452F] mt-0.5 shrink-0" />
                <span>অ্যাপটি <code className="px-1 bg-[#FAF8F3] rounded">sabbirshop-48179</code> প্রোজেক্ট এবং Firebase Analytics-এর সাথে সংযুক্ত করা হয়েছে।</span>
              </li>
              <li className="flex items-start gap-2">
                <CheckCircle2 className="w-4 h-4 text-[#14452F] mt-0.5 shrink-0" />
                <span>Firebase Console-এ Authentication (Google Sign-In), Firestore Database এবং Authorized Domains চালু রাখুন।</span>
              </li>
              <li className="flex items-start gap-2">
                <CheckCircle2 className="w-4 h-4 text-[#14452F] mt-0.5 shrink-0" />
                <span><code className="px-1 bg-[#FAF8F3] rounded">firestore.rules</code> ফাইলটি আপনার <code className="px-1 bg-[#FAF8F3] rounded">sabbirshop-48179</code> প্রোজেক্টের Firestore Rules-এ প্রকাশ করুন।</span>
              </li>
            </ul>
          </div>
        </section>
      )}
    </div>
  );
};
