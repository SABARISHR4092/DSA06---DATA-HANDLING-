/**
 * Utility functions for human-readable real-time formatting in EarthWatch.
 */

export function formatRealTime(date: Date = new Date()): { local: string; utc: string; dateStr: string; timezone: string } {
  // Get user's local timezone abbreviation / name (e.g., IST, EST, PST)
  const tzName = Intl.DateTimeFormat().resolvedOptions().timeZone;
  
  // Local time formatted (e.g., 08:14:25 PM)
  const localTime = date.toLocaleTimeString(undefined, {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: true
  });

  // Short timezone indicator
  const tzShort = date.toLocaleTimeString(undefined, { timeZoneName: 'short' }).split(' ').pop() || tzName;

  // UTC time formatted (e.g., 14:44:25 UTC)
  const utcHours = String(date.getUTCHours()).padStart(2, '0');
  const utcMinutes = String(date.getUTCMinutes()).padStart(2, '0');
  const utcSeconds = String(date.getUTCSeconds()).padStart(2, '0');
  const utcTime = `${utcHours}:${utcMinutes}:${utcSeconds} UTC`;

  // Date formatted (e.g., Tue, 24 Nov 2026)
  const dateStr = date.toLocaleDateString(undefined, {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    year: 'numeric'
  });

  return {
    local: `${localTime} (${tzShort})`,
    utc: utcTime,
    dateStr,
    timezone: tzName
  };
}

export function formatEventTime(isoString: string): { local: string; relative: string; utc: string } {
  try {
    const d = new Date(isoString);
    if (isNaN(d.getTime())) {
      return { local: isoString, relative: 'Recent', utc: isoString };
    }

    const local = d.toLocaleString(undefined, {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      hour12: true
    });

    const now = new Date();
    const diffMs = now.getTime() - d.getTime();
    const diffMins = Math.floor(diffMs / 60000);
    const diffHours = Math.floor(diffMins / 60);
    const diffDays = Math.floor(diffHours / 24);

    let relative = 'Just now';
    if (diffMins > 0 && diffMins < 60) {
      relative = `${diffMins}m ago`;
    } else if (diffHours >= 1 && diffHours < 24) {
      relative = `${diffHours}h ago`;
    } else if (diffDays >= 1) {
      relative = `${diffDays}d ago`;
    } else if (diffMs < 0) {
      relative = 'Live update';
    }

    const utc = d.toUTCString();

    return { local, relative, utc };
  } catch (e) {
    return { local: isoString, relative: 'Recent', utc: isoString };
  }
}
