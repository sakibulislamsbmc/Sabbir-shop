import React from 'react';
import { AlertTriangle, RotateCcw } from 'lucide-react';

interface State {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<{ children: React.ReactNode }, State> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error): State {
    return { hasError: true, message: error.message || 'অপ্রত্যাশিত ত্রুটি ঘটেছে।' };
  }

  render() {
    if (this.state.hasError) {
      let friendly = this.state.message;
      try {
        const parsed = JSON.parse(this.state.message);
        if (parsed?.error) {
          friendly = `ডেটাবেস অপারেশনে সমস্যা (${parsed.operationType || 'write'}): ${parsed.error}`;
        }
      } catch {
        // plain error string
      }

      return (
        <div className="min-h-screen bg-[#FAF8F3] flex items-center justify-center p-6">
          <div className="max-w-md w-full bg-white border border-[#E6E0D4] rounded-2xl p-6 space-y-4">
            <div className="w-11 h-11 rounded-xl bg-red-50 text-red-700 flex items-center justify-center">
              <AlertTriangle className="w-6 h-6" />
            </div>
            <h2 className="text-xl font-bold text-[#1E2421]">সিস্টেমে একটি ত্রুটি হয়েছে</h2>
            <p className="text-sm text-[#5B645E] break-words">{friendly}</p>
            <button
              onClick={() => window.location.reload()}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#14452F] text-white text-sm font-medium hover:bg-[#0f3624] transition-colors"
            >
              <RotateCcw className="w-4 h-4" />
              অ্যাপ রিলোড করুন
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
