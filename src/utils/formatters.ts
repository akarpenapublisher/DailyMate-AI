const BULAN_ID = [
  'Januari',
  'Februari',
  'Maret',
  'April',
  'Mei',
  'Juni',
  'Juli',
  'Agustus',
  'September',
  'Oktober',
  'November',
  'Desember',
];

const HARI_ID = ['Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'];

/** Format YYYY-MM-DD as "DD MMMM YYYY" in Indonesian (e.g., "06 Desember 2026"). */
export function formatTanggalID(dateStr: string): string {
  if (!dateStr) return '-';
  const parts = dateStr.split('-').map(Number);
  if (parts.length !== 3 || parts.some(isNaN)) return dateStr;
  const [y, m, d] = parts;
  const dd = String(d).padStart(2, '0');
  const monthName = BULAN_ID[m - 1] ?? String(m);
  return `${dd} ${monthName} ${y}`;
}

export function getHariTanggalWIB(date: Date = new Date()): {
  hari: string;
  tanggalFormatted: string;
  isoDate: string;
  jam24: string;
  salam: string;
} {
  const formatter = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Jakarta',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  });
  const parts = Object.fromEntries(formatter.formatToParts(date).map((p) => [p.type, p.value]));
  const isoDate = `${parts.year}-${parts.month}-${parts.day}`;
  const hour = Number(parts.hour);
  const minute = parts.minute;
  const jam24 = `${String(hour).padStart(2, '0')}:${minute}`;

  const wibDate = new Date(`${isoDate}T12:00:00+07:00`);
  const hari = HARI_ID[wibDate.getDay()] ?? 'Hari ini';

  let salam = 'Selamat Malam';
  if (hour >= 4 && hour < 11) salam = 'Selamat Pagi';
  else if (hour >= 11 && hour < 15) salam = 'Selamat Siang';
  else if (hour >= 15 && hour < 18) salam = 'Selamat Sore';

  return {
    hari,
    tanggalFormatted: formatTanggalID(isoDate),
    isoDate,
    jam24,
    salam,
  };
}

/** Format numeric amount in IDR (Rupiah). */
export function formatIDR(amount: number): string {
  return new Intl.NumberFormat('id-ID', {
    style: 'currency',
    currency: 'IDR',
    maximumFractionDigits: 0,
  }).format(Math.round(amount));
}

export function sanitizeText(input: unknown, maxLength = 500): string {
  if (typeof input !== 'string') return '';
  return input.replace(/[\u0000-\u001F\u007F]/g, '').trim().slice(0, maxLength);
}
