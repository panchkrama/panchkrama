'use client';

import React, { useEffect, useState } from 'react';
import { Download, PlusSquare, Share, Smartphone, X } from 'lucide-react';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

export function InstallAppBanner() {
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [platform, setPlatform] = useState<'android_ready' | 'ios' | 'generic' | 'hidden'>('hidden');
  const [showIosGuide, setShowIosGuide] = useState(false);

  useEffect(() => {
    if (typeof window === 'undefined') return;

    const isStandalone =
      window.matchMedia('(display-mode: standalone)').matches ||
      (window.navigator as Navigator & { standalone?: boolean }).standalone === true;

    if (isStandalone || sessionStorage.getItem('panchkram_install_dismissed') === '1') {
      return;
    }

    const ua = window.navigator.userAgent;
    const isIos = /iPad|iPhone|iPod/.test(ua) && !(window as Window & { MSStream?: unknown }).MSStream;

    const onBeforeInstall = (e: Event) => {
      e.preventDefault();
      setDeferredPrompt(e as BeforeInstallPromptEvent);
      setPlatform('android_ready');
    };

    const onAppInstalled = () => {
      setPlatform('hidden');
      setDeferredPrompt(null);
    };

    window.addEventListener('beforeinstallprompt', onBeforeInstall);
    window.addEventListener('appinstalled', onAppInstalled);

    // Show iOS instruction card or generic mobile install prompt immediately
    const timer = window.setTimeout(() => {
      setPlatform((prev) => {
        if (prev === 'android_ready') return prev;
        return isIos ? 'ios' : 'generic';
      });
    }, 400);

    return () => {
      window.clearTimeout(timer);
      window.removeEventListener('beforeinstallprompt', onBeforeInstall);
      window.removeEventListener('appinstalled', onAppInstalled);
    };
  }, []);

  async function handleInstallClick() {
    if (deferredPrompt) {
      await deferredPrompt.prompt();
      const choice = await deferredPrompt.userChoice;
      if (choice.outcome === 'accepted') {
        setPlatform('hidden');
      }
      setDeferredPrompt(null);
    } else if (platform === 'ios') {
      setShowIosGuide((v) => !v);
    } else {
      setShowIosGuide((v) => !v);
    }
  }

  function handleDismiss() {
    if (typeof window !== 'undefined') {
      sessionStorage.setItem('panchkram_install_dismissed', '1');
    }
    setPlatform('hidden');
  }

  if (platform === 'hidden') return null;

  return (
    <div className="no-print w-full max-w-2xl mx-auto px-4 pt-3">
      <div className="ios-card p-3 border-teal-200/80 bg-gradient-to-r from-teal-50/90 via-white to-white">
        <div className="flex items-center justify-between gap-2.5">
          <div className="flex items-center gap-2.5 min-w-0">
            <img
              src="/icons/icon-192.png"
              alt="Panchkram App Icon"
              className="w-10 h-10 rounded-xl border border-slate-200 bg-white object-contain shrink-0 shadow-xs"
            />
            <div className="min-w-0">
              <p className="text-[13px] font-extrabold text-slate-900 truncate">
                Install Panchkram as App
              </p>
              <p className="text-[11px] text-slate-600 truncate">
                फ़ोन होम स्क्रीन पर ऐप की तरह इंस्टॉल करें
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={handleInstallClick}
              className="h-9 px-3 rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-xs font-bold inline-flex items-center gap-1.5 transition-colors"
            >
              <Download className="w-3.5 h-3.5" />
              Install
            </button>
            <button
              type="button"
              onClick={handleDismiss}
              aria-label="Dismiss install prompt"
              className="w-8 h-8 rounded-full text-slate-400 hover:text-slate-700 hover:bg-slate-100 flex items-center justify-center"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {showIosGuide && (
          <div className="mt-2.5 pt-2.5 border-t border-teal-100 text-[11.5px] text-slate-700 space-y-1">
            {platform === 'ios' ? (
              <p className="flex items-center flex-wrap gap-1">
                <span>On iPhone/iPad Safari: tap</span>
                <span className="inline-flex items-center gap-1 font-bold text-teal-800 bg-teal-50 px-1.5 py-0.5 rounded">
                  <Share className="w-3 h-3" /> Share
                </span>
                <span>then choose</span>
                <span className="inline-flex items-center gap-1 font-bold text-teal-800 bg-teal-50 px-1.5 py-0.5 rounded">
                  <PlusSquare className="w-3 h-3" /> Add to Home Screen
                </span>
              </p>
            ) : (
              <p className="flex items-center gap-1.5">
                <Smartphone className="w-3.5 h-3.5 text-teal-700 shrink-0" />
                <span>
                  Open browser menu (<strong>⋮</strong>) and tap{' '}
                  <strong>Install app / Add to Home screen</strong>.
                </span>
              </p>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
