/**
 * NOAA astronomical sunrise/sunset calculation for any date and coordinates.
 * Pure mathematical calculation (no API key or fabricated data).
 */

export interface SolarTimes {
  sunrise: string; // e.g. "06:12 AM"
  sunset: string; // e.g. "06:28 PM"
  goldenMorningEnd: string;
  goldenEveningStart: string;
  sunriseMins: number; // minutes from midnight local
  sunsetMins: number; // minutes from midnight local
}

const toRad = (deg: number) => (deg * Math.PI) / 180;
const toDeg = (rad: number) => (rad * 180) / Math.PI;

export const formatMinutesTo12h = (totalMinutes: number): string => {
  const normalized = ((Math.round(totalMinutes) % 1440) + 1440) % 1440;
  const h24 = Math.floor(normalized / 60);
  const m = normalized % 60;
  const period = h24 >= 12 ? 'PM' : 'AM';
  const h12 = h24 % 12 === 0 ? 12 : h24 % 12;
  return `${String(h12).padStart(2, '0')}:${String(m).padStart(2, '0')} ${period}`;
};

export function calculateSolarTimes(
  lat: number,
  lng: number,
  dateStr?: string
): SolarTimes | null {
  try {
    const date = dateStr ? new Date(`${dateStr}T12:00:00`) : new Date();
    if (isNaN(date.getTime())) return null;

    const start = new Date(date.getFullYear(), 0, 0);
    const diff = date.getTime() - start.getTime();
    const dayOfYear = Math.floor(diff / 86400000);

    // Fractional year (radians)
    const gamma = ((2 * Math.PI) / 365) * (dayOfYear - 1);

    // Equation of time (minutes)
    const eqTime =
      229.18 *
      (0.000075 +
        0.001868 * Math.cos(gamma) -
        0.032077 * Math.sin(gamma) -
        0.014615 * Math.cos(2 * gamma) -
        0.040849 * Math.sin(2 * gamma));

    // Solar declination (radians)
    const decl =
      0.006918 -
      0.399912 * Math.cos(gamma) +
      0.070257 * Math.sin(gamma) -
      0.006758 * Math.cos(2 * gamma) +
      0.000907 * Math.sin(2 * gamma) -
      0.002697 * Math.cos(3 * gamma) +
      0.00148 * Math.sin(3 * gamma);

    const latRad = toRad(lat);
    const zenithRad = toRad(90.833); // official sunrise/sunset
    const cosHA =
      Math.cos(zenithRad) / (Math.cos(latRad) * Math.cos(decl)) -
      Math.tan(latRad) * Math.tan(decl);

    if (cosHA < -1 || cosHA > 1) return null; // polar day/night

    const haDeg = toDeg(Math.acos(cosHA));
    const tzOffsetMins = -date.getTimezoneOffset(); // local offset from UTC in minutes

    const sunriseUTC = 720 - 4 * (lng + haDeg) - eqTime;
    const sunsetUTC = 720 - 4 * (lng - haDeg) - eqTime;

    const sunriseMins = sunriseUTC + tzOffsetMins;
    const sunsetMins = sunsetUTC + tzOffsetMins;

    return {
      sunrise: formatMinutesTo12h(sunriseMins),
      sunset: formatMinutesTo12h(sunsetMins),
      goldenMorningEnd: formatMinutesTo12h(sunriseMins + 45),
      goldenEveningStart: formatMinutesTo12h(sunsetMins - 45),
      sunriseMins: ((Math.round(sunriseMins) % 1440) + 1440) % 1440,
      sunsetMins: ((Math.round(sunsetMins) % 1440) + 1440) % 1440
    };
  } catch {
    return null;
  }
}
