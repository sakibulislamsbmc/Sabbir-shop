import { AccountKey, DatePreset, ExpensePaymentMethod, PaymentMethod } from '../types/accounting';

export function formatBDT(amount: number, showDecimals = false): string {
  const safe = Number.isFinite(amount) ? amount : 0;
  const formatted = new Intl.NumberFormat('en-US', {
    minimumFractionDigits: showDecimals ? 2 : 0,
    maximumFractionDigits: showDecimals ? 2 : 2,
  }).format(Math.abs(safe));
  return `${safe < 0 ? '-' : ''}৳${formatted}`;
}

export function formatNumber(num: number, decimals = 2): string {
  const safe = Number.isFinite(num) ? num : 0;
  return new Intl.NumberFormat('en-US', {
    minimumFractionDigits: 0,
    maximumFractionDigits: decimals,
  }).format(safe);
}

export function todayISO(): string {
  const d = new Date();
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function offsetDateISO(daysDelta: number): string {
  const d = new Date();
  d.setDate(d.getDate() + daysDelta);
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function getPresetRange(
  preset: DatePreset,
  customStart?: string,
  customEnd?: string
): { start: string; end: string } {
  const today = todayISO();
  const now = new Date();

  switch (preset) {
    case 'today':
      return { start: today, end: today };
    case 'yesterday': {
      const y = offsetDateISO(-1);
      return { start: y, end: y };
    }
    case 'last7':
      return { start: offsetDateISO(-6), end: today };
    case 'thisMonth': {
      const start = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-01`;
      return { start, end: today };
    }
    case 'lastMonth': {
      const firstOfThisMonth = new Date(now.getFullYear(), now.getMonth(), 1);
      const lastOfPrevMonth = new Date(firstOfThisMonth.getTime() - 86400000);
      const firstOfPrevMonth = new Date(lastOfPrevMonth.getFullYear(), lastOfPrevMonth.getMonth(), 1);
      const fmt = (d: Date) =>
        `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
      return { start: fmt(firstOfPrevMonth), end: fmt(lastOfPrevMonth) };
    }
    case 'custom':
      return { start: customStart || today, end: customEnd || today };
    case 'all':
    default:
      return { start: '2000-01-01', end: '2099-12-31' };
  }
}

export function isDateInRange(dateStr: string, start: string, end: string): boolean {
  if (!dateStr) return false;
  return dateStr >= start && dateStr <= end;
}

export function formatDateDisplay(dateStr: string): string {
  if (!dateStr) return '-';
  const parts = dateStr.split('-');
  if (parts.length !== 3) return dateStr;
  return `${parts[2]}/${parts[1]}/${parts[0]}`;
}

export function generateId(prefix = 'doc'): string {
  const rand = Math.random().toString(36).slice(2, 8);
  const ts = Date.now().toString(36);
  return `${prefix}_${ts}_${rand}`.replace(/[^a-zA-Z0-9_-]/g, '');
}

export function generateInvoiceNo(prefix: string): string {
  const d = new Date();
  const ymd = `${String(d.getFullYear()).slice(-2)}${String(d.getMonth() + 1).padStart(2, '0')}${String(d.getDate()).padStart(2, '0')}`;
  const rand = Math.floor(100 + Math.random() * 900);
  return `${prefix}-${ymd}-${rand}`;
}

export const PAYMENT_METHOD_LABELS: Record<PaymentMethod | ExpensePaymentMethod, string> = {
  Cash: 'নগদ (Cash)',
  bKash: 'বিকাশ (bKash)',
  Nagad: 'নগদ অ্যাপ (Nagad)',
  Bank: 'ব্যাংক (Bank)',
  Card: 'কার্ড (Card)',
  Due: 'বাকি (Due)',
  Unpaid: 'অপরিশোধিত (Unpaid)',
};

export const ACCOUNT_LABELS: Record<AccountKey, string> = {
  Cash: 'হাতে নগদ টাকা',
  bKash: 'বিকাশ অ্যাকাউন্ট',
  Nagad: 'নগদ অ্যাকাউন্ট',
  Bank: 'ব্যাংক অ্যাকাউন্ট',
  Card: 'কার্ড সেটেলমেন্ট',
};

export const EXPENSE_CATEGORIES = [
  'প্যাকেজিং (Packaging)',
  'ডেলিভারি (Delivery)',
  'যাতায়াত (Transportation)',
  'বিদ্যুৎ বিল (Electricity)',
  'গ্যাস বিল (Gas)',
  'পানি বিল (Water)',
  'মার্কেটিং (Marketing)',
  'সরঞ্জাম (Equipment)',
  'দোকান ভাড়া (Rent)',
  'ইন্টারনেট ও মোবাইল (Internet/Mobile)',
  'কর্মচারী বেতন (Staff Cost)',
  'কাঁচামাল তাৎক্ষণিক ক্রয় (Misc Ingredient)',
  'অন্যান্য খরচ (Miscellaneous)',
];

export function exportToCSV(filename: string, headers: string[], rows: (string | number)[][]): void {
  const escapeCell = (val: string | number) => {
    const str = String(val ?? '');
    if (str.includes(',') || str.includes('"') || str.includes('\n')) {
      return `"${str.replace(/"/g, '""')}"`;
    }
    return str;
  };
  const csvContent =
    '\uFEFF' +
    [headers.map(escapeCell).join(','), ...rows.map((r) => r.map(escapeCell).join(','))].join('\n');
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.setAttribute('download', `${filename}.csv`);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}
