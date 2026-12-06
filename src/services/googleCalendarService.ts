import type { AgendaItem } from '../types/dailymate';

const CALENDAR_BASE = 'https://www.googleapis.com/calendar/v3/calendars/primary/events';
const DRIVE_UPLOAD_BASE = 'https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart';

interface GoogleEventResponse {
  id: string;
  summary?: string;
  description?: string;
  location?: string;
  status?: string;
  start?: { dateTime?: string; date?: string; timeZone?: string };
  end?: { dateTime?: string; date?: string; timeZone?: string };
  extendedProperties?: { private?: { dailymateId?: string } };
}

function toWibIso(dateStr: string, timeStr: string): string {
  const hhmm = timeStr.length === 5 ? `${timeStr}:00` : timeStr;
  return `${dateStr}T${hhmm}+07:00`;
}

function parseGoogleDate(dt?: string, dateOnly?: string): { date: string; time: string } {
  if (dt) {
    const parsed = new Date(dt);
    const fmt = new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Asia/Jakarta',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    });
    const parts = Object.fromEntries(fmt.formatToParts(parsed).map((p) => [p.type, p.value]));
    return {
      date: `${parts.year}-${parts.month}-${parts.day}`,
      time: `${parts.hour}:${parts.minute}`,
    };
  }
  // Event seharian (date-only): pakai tanggal event itu sendiri; bila tidak
  // ada sama sekali, pakai tanggal hari ini (WIB), bukan tanggal hardcode.
  const todayWib = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Jakarta',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date());
  return { date: dateOnly ?? todayWib, time: '09:00' };
}

export async function fetchGoogleCalendarEvents(
  accessToken: string,
  ownerId: string,
  timeMinIso?: string
): Promise<AgendaItem[]> {
  const params = new URLSearchParams({
    singleEvents: 'true',
    orderBy: 'startTime',
    maxResults: '40',
    timeMin: timeMinIso ?? new Date(Date.now() - 7 * 86400_000).toISOString(),
  });

  const res = await fetch(`${CALENDAR_BASE}?${params.toString()}`, {
    headers: { Authorization: `Bearer ${accessToken}` },
  });

  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`Google Calendar API error (${res.status}): ${errText}`);
  }

  const data = (await res.json()) as { items?: GoogleEventResponse[] };
  return (data.items ?? []).map((ev) => {
    const start = parseGoogleDate(ev.start?.dateTime, ev.start?.date);
    const end = parseGoogleDate(ev.end?.dateTime, ev.end?.date);
    return {
      id: ev.extendedProperties?.private?.dailymateId || `gcal_${ev.id}`,
      ownerId,
      title: ev.summary || '(Tanpa Judul)',
      description: ev.description,
      category: 'Personal',
      startDate: start.date,
      startTime: start.time,
      endDate: end.date,
      endTime: end.time,
      timezone: 'Asia/Jakarta',
      location: ev.location,
      priority: 'Medium',
      status: ev.status === 'cancelled' ? 'Cancelled' : 'Confirmed',
      visibility: 'private',
      googleCalendarEventId: ev.id,
    };
  });
}

export async function pushAgendaToGoogleCalendar(
  accessToken: string,
  agenda: AgendaItem
): Promise<string> {
  const payload = {
    summary: agenda.title,
    description: agenda.description ?? agenda.notes ?? '',
    location: agenda.location ?? '',
    start: {
      dateTime: toWibIso(agenda.startDate, agenda.startTime),
      timeZone: 'Asia/Jakarta',
    },
    end: {
      dateTime: toWibIso(agenda.endDate || agenda.startDate, agenda.endTime),
      timeZone: 'Asia/Jakarta',
    },
    extendedProperties: {
      private: {
        dailymateId: agenda.id,
      },
    },
  };

  if (agenda.googleCalendarEventId) {
    const res = await fetch(`${CALENDAR_BASE}/${encodeURIComponent(agenda.googleCalendarEventId)}`, {
      method: 'PATCH',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(payload),
    });
    if (!res.ok) {
      throw new Error(`Gagal memperbarui Google Calendar event (${res.status})`);
    }
    const updated = (await res.json()) as { id: string };
    return updated.id;
  }

  const res = await fetch(CALENDAR_BASE, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(payload),
  });
  if (!res.ok) {
    throw new Error(`Gagal membuat Google Calendar event (${res.status})`);
  }
  const created = (await res.json()) as { id: string };
  return created.id;
}

export async function deleteGoogleCalendarEvent(
  accessToken: string,
  googleCalendarEventId: string
): Promise<void> {
  const res = await fetch(`${CALENDAR_BASE}/${encodeURIComponent(googleCalendarEventId)}`, {
    method: 'DELETE',
    headers: { Authorization: `Bearer ${accessToken}` },
  });
  if (!res.ok && res.status !== 404) {
    throw new Error(`Gagal menghapus Google Calendar event (${res.status})`);
  }
}

export async function uploadAttachmentToGoogleDrive(
  accessToken: string,
  file: File
): Promise<{ id: string; name: string; webViewLink?: string }> {
  const metadata = { name: `DailyMate-${file.name}` };
  const form = new FormData();
  form.append('metadata', new Blob([JSON.stringify(metadata)], { type: 'application/json' }));
  form.append('file', file);

  const res = await fetch(`${DRIVE_UPLOAD_BASE}&fields=id,name,webViewLink`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${accessToken}` },
    body: form,
  });
  if (!res.ok) {
    throw new Error(`Google Drive upload error (${res.status})`);
  }
  return (await res.json()) as { id: string; name: string; webViewLink?: string };
}
