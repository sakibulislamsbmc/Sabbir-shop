import React, { useState } from 'react';
import { CheckCircle2, Download, ExternalLink, Share, Smartphone, X } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';

interface PWAInstallButtonProps {
  variant?: 'header' | 'sidebar' | 'drawer' | 'card';
}

export const PWAInstallButton: React.FC<PWAInstallButtonProps> = ({ variant = 'header' }) => {
  const { isInstallable, isInstalled, isIOS, isInIframe, install } = usePWAInstall();
  const [showGuideModal, setShowGuideModal] = useState(false);

  // Hide header, sidebar, and drawer install triggers when already running in standalone mode
  if (isInstalled && variant !== 'card') {
    return null;
  }

  // For header and sidebar, only surface when native prompt or iOS Safari is detected
  if ((variant === 'header' || variant === 'sidebar') && !isInstallable && !isIOS) {
    return null;
  }

  const handleTriggerInstall = async () => {
    if (isInstallable) {
      const accepted = await install();
      if (!accepted) return;
      return;
    }
    setShowGuideModal(true);
  };

  const renderTrigger = () => {
    if (variant === 'card') {
      return (
        <section className="bg-white border border-[#E6E0D4] rounded-2xl p-5 sm:p-6 space-y-4">
          <div className="flex items-center justify-between gap-3 border-b border-[#E6E0D4] pb-3">
            <div className="flex items-center gap-2.5">
              <Smartphone className="w-5 h-5 text-[#14452F]" />
              <div>
                <h3 className="text-base font-bold text-[#1E2421]">মোবাইল অ্যাপ ইনস্টলেশন</h3>
                <p className="text-xs text-[#5B645E]">
                  ফোন বা কম্পিউটারের হোম স্ক্রিনে অ্যাপ হিসেবে ইনস্টল করে দ্রুত ব্যবহার করুন
                </p>
              </div>
            </div>
          </div>

          {isInstalled ? (
            <div className="flex items-center gap-2.5 p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 text-sm text-emerald-900">
              <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0" />
              <span>অ্যাপটি ইতিমধ্যে আপনার ডিভাইসে মোবাইল অ্যাপ হিসেবে ইনস্টল করা আছে।</span>
            </div>
          ) : (
            <div className="flex flex-wrap items-center justify-between gap-3">
              <p className="text-sm text-[#5B645E] max-w-xl">
                এক ক্লিকেই আপনার ফোনের হোম স্ক্রিনে <strong>Sabbir Shop</strong> অ্যাপটি যোগ করতে পারবেন—ব্রাউজার বার ছাড়াই সাধারণ মোবাইল অ্যাপের মতো চলবে।
              </p>
              <button
                type="button"
                onClick={handleTriggerInstall}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#14452F] text-white text-sm font-semibold hover:bg-[#0f3624] transition-colors min-h-[44px] cursor-pointer shrink-0"
              >
                <Download className="w-4 h-4" />
                {isInstallable
                  ? 'অ্যাপ ইনস্টল করুন'
                  : isIOS
                  ? 'iPhone / iPad-এ ইনস্টল করুন'
                  : 'মোবাইল অ্যাপ ইনস্টল গাইড'}
              </button>
            </div>
          )}
        </section>
      );
    }

    if (variant === 'drawer') {
      return (
        <button
          type="button"
          onClick={handleTriggerInstall}
          className="w-full flex items-center justify-center gap-2 py-3 px-4 rounded-xl bg-[#14452F]/10 border border-[#14452F]/25 text-[#14452F] font-semibold text-sm min-h-[46px] cursor-pointer hover:bg-[#14452F]/15 transition-colors"
        >
          <Smartphone className="w-4 h-4 shrink-0" />
          <span>{isInstallable ? 'মোবাইল অ্যাপ ইনস্টল করুন' : 'হোম স্ক্রিনে অ্যাপ যোগ করুন'}</span>
        </button>
      );
    }

    if (variant === 'sidebar') {
      return (
        <button
          type="button"
          onClick={handleTriggerInstall}
          className="w-full flex items-center justify-center gap-2 px-3.5 py-2.5 rounded-xl border border-[#14452F]/30 bg-[#FAF8F3] text-[#14452F] text-xs font-semibold hover:bg-[#14452F] hover:text-white transition-colors min-h-[40px] cursor-pointer"
        >
          <Download className="w-4 h-4 shrink-0" />
          <span>{isIOS && !isInstallable ? 'হোম স্ক্রিনে যোগ করুন' : 'অ্যাপ ইনস্টল করুন'}</span>
        </button>
      );
    }

    // Default: 'header'
    return (
      <button
        type="button"
        onClick={handleTriggerInstall}
        className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-[#14452F]/30 bg-[#FAF8F3] text-[#14452F] text-xs sm:text-sm font-semibold hover:bg-[#14452F] hover:text-white transition-colors whitespace-nowrap shrink-0 min-h-[40px] cursor-pointer"
      >
        <Download className="w-4 h-4 shrink-0" />
        <span className="hidden sm:inline">অ্যাপ ইনস্টল</span>
        <span className="sm:hidden">ইনস্টল</span>
      </button>
    );
  };

  return (
    <>
      {renderTrigger()}

      {showGuideModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-xs p-4 no-print">
          <div className="w-full max-w-md rounded-2xl bg-white border border-[#E6E0D4] p-6 shadow-xl space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <div className="w-10 h-10 rounded-xl bg-[#14452F] text-white flex items-center justify-center shrink-0">
                  <Smartphone className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-base font-bold text-[#1E2421]">
                    {isIOS ? 'iPhone / iPad-এ ইনস্টল করুন' : 'মোবাইলে অ্যাপ ইনস্টল করুন'}
                  </h3>
                  <p className="text-xs text-[#5B645E]">Sabbir Shop: Healthy Bites</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowGuideModal(false)}
                className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg text-[#5B645E] hover:bg-[#FAF8F3] cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {isInIframe && (
              <div className="p-3.5 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-950 space-y-2">
                <p>
                  অ্যাপটি এখন প্রিভিউ ফ্রেমের ভেতরে খোলা আছে। মোবাইলে ইনস্টল করতে নিচের লিংকে ট্যাপ করে সরাসরি আপনার ব্রাউজারে (Chrome বা Safari) খুলুন:
                </p>
                <a
                  href={typeof window !== 'undefined' ? window.location.href : '/'}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 font-semibold text-[#14452F] underline"
                >
                  নতুন ট্যাবে অ্যাপটি খুলুন <ExternalLink className="w-3.5 h-3.5" />
                </a>
              </div>
            )}

            {isIOS ? (
              <ol className="space-y-2.5 text-sm text-[#1E2421] bg-[#FAF8F3] p-4 rounded-xl border border-[#E6E0D4]">
                <li className="flex items-start gap-2">
                  <span className="font-bold text-[#14452F]">১.</span>
                  <span>
                    Safari ব্রাউজারের নিচের বারে থাকা{' '}
                    <span className="inline-flex items-center gap-1 font-semibold text-[#14452F]">
                      <Share className="w-3.5 h-3.5" /> Share
                    </span>{' '}
                    বাটনে ট্যাপ করুন।
                  </span>
                </li>
                <li className="flex items-start gap-2">
                  <span className="font-bold text-[#14452F]">২.</span>
                  <span>
                    নিচে স্ক্রল করে <strong>Add to Home Screen</strong> নির্বাচন করুন।
                  </span>
                </li>
                <li className="flex items-start gap-2">
                  <span className="font-bold text-[#14452F]">৩.</span>
                  <span>
                    উপরের ডানদিকে <strong>Add</strong> চাপলেই হোম স্ক্রিনে অ্যাপ আইকন চলে আসবে।
                  </span>
                </li>
              </ol>
            ) : (
              <ol className="space-y-2.5 text-sm text-[#1E2421] bg-[#FAF8F3] p-4 rounded-xl border border-[#E6E0D4]">
                <li className="flex items-start gap-2">
                  <span className="font-bold text-[#14452F]">১.</span>
                  <span>
                    Android Chrome ব্রাউজারের উপরের ডানদিকে থাকা <strong>⋮ (মেনু)</strong> আইকনে ট্যাপ করুন।
                  </span>
                </li>
                <li className="flex items-start gap-2">
                  <span className="font-bold text-[#14452F]">২.</span>
                  <span>
                    <strong>Install app</strong> অথবা <strong>Add to Home screen</strong> অপশনে ট্যাপ করুন।
                  </span>
                </li>
                <li className="flex items-start gap-2">
                  <span className="font-bold text-[#14452F]">৩.</span>
                  <span>
                    <strong>Install</strong> নিশ্চিত করলেই ফোনে অ্যাপটি ইনস্টল হয়ে যাবে।
                  </span>
                </li>
              </ol>
            )}

            <button
              type="button"
              onClick={() => setShowGuideModal(false)}
              className="w-full py-2.5 rounded-xl bg-[#14452F] text-white text-sm font-semibold hover:bg-[#0f3624] transition-colors min-h-[44px] cursor-pointer"
            >
              বুঝেছি
            </button>
          </div>
        </div>
      )}
    </>
  );
};
