import { config } from './config.js';

export function nowInMexico() {
  return new Date(new Date().toLocaleString('en-US', { timeZone: config.tz }));
}

export function fiscalSnapshot() {
  const now = nowInMexico();
  const year = now.getFullYear();
  const month = now.getMonth();
  const day = now.getDate();
  const lastDay = new Date(year, month + 1, 0).getDate();
  const daysLeftInMonth = lastDay - day;
  const monthName = now.toLocaleDateString('es-MX', { month: 'long', timeZone: config.tz });

  return {
    timezone: config.tz,
    today: now.toLocaleDateString('es-MX', {
      weekday: 'long',
      year: 'numeric',
      month: 'long',
      day: 'numeric',
      timeZone: config.tz
    }),
    isoDate: `${year}-${String(month + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`,
    year,
    month: month + 1,
    daysLeftInMonth,
    monthCloseWarning:
      daysLeftInMonth <= 7
        ? `Cierre de ${monthName}: quedan ${daysLeftInMonth} día(s). Varios portales de gasolina solo facturan dentro del mismo mes.`
        : null,
    notes: [
      'CFDI 4.0: RFC, nombre, régimen y CP deben coincidir con la constancia del SAT.',
      'Gasolina: desde abril 2026 el CFDI debe incluir el complemento de hidrocarburos.',
      'El XML es el comprobante válido; el PDF es solo representación impresa.',
      'Plazos cortos típicos: OXXO Gas 48 h, Oktan mismo día, Rendichicas 24 h.'
    ]
  };
}

export function normalizeRfc(rfc) {
  return String(rfc || '')
    .trim()
    .toUpperCase()
    .replace(/\s+/g, '');
}

export function isValidRfc(rfc) {
  return /^[A-ZÑ&]{3,4}\d{6}[A-Z0-9]{3}$/.test(normalizeRfc(rfc));
}

export function personTypeFromRfc(rfc) {
  return normalizeRfc(rfc).length === 12 ? 'moral' : 'fisica';
}
