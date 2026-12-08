import { useState, useEffect, useCallback } from 'react';

const STORAGE_KEY = 'dndTracker_DistanceUnit';
const CHANGE_EVENT = 'dnd-distance-unit-change';

export function getDistanceUnit() {
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    return saved === 'm' ? 'm' : 'ft';
  } catch {
    return 'ft';
  }
}

export function setDistanceUnit(nextUnit) {
  const clean = nextUnit === 'm' ? 'm' : 'ft';
  try {
    localStorage.setItem(STORAGE_KEY, clean);
  } catch {}
  window.dispatchEvent(new CustomEvent(CHANGE_EVENT, { detail: clean }));
}

export function useDistanceUnit() {
  const [unit, setUnitState] = useState(getDistanceUnit);

  useEffect(() => {
    const onChange = (e) => {
      const next = e.detail === 'm' ? 'm' : 'ft';
      setUnitState(next);
    };
    const onStorage = (e) => {
      if (e.key === STORAGE_KEY) {
        setUnitState(e.newValue === 'm' ? 'm' : 'ft');
      }
    };
    window.addEventListener(CHANGE_EVENT, onChange);
    window.addEventListener('storage', onStorage);
    return () => {
      window.removeEventListener(CHANGE_EVENT, onChange);
      window.removeEventListener('storage', onStorage);
    };
  }, []);

  const updateUnit = useCallback((next) => {
    setDistanceUnit(next);
  }, []);

  const toggleUnit = useCallback(() => {
    setDistanceUnit(getDistanceUnit() === 'ft' ? 'm' : 'ft');
  }, []);

  return [unit, updateUnit, toggleUnit];
}

function parseLocalizedNumber(str) {
  return parseFloat(String(str).replace(',', '.'));
}

function metersToFeet(meters) {
  if (!Number.isFinite(meters) || meters <= 0) return '0';
  // Official D&D 5e grid conversion: 1.5 m = 5 ft
  const rawFt = (meters / 1.5) * 5;
  const rounded = Math.max(1, Math.round(rawFt));
  return String(rounded);
}

function feetToMeters(feet) {
  if (!Number.isFinite(feet) || feet <= 0) return '0';
  // Official D&D 5e grid conversion: 5 ft = 1.5 m (ft * 0.3)
  const rawM = Math.round(feet * 3) / 10;
  if (Number.isInteger(rawM)) return String(rawM);
  return rawM.toFixed(1).replace('.', ',');
}

/**
 * Converts distance mentions inside D&D 5e text (ranges, areas, spell descriptions,
 * weapon masteries) on the fly to either feet ('ft') or meters ('m') using the
 * official D&D 5e 5 ft = 1,5 m grid ratio.
 */
export function formatDistances(text, unit = getDistanceUnit()) {
  if (text === null || text === undefined) return '';
  const str = String(text);
  if (!str) return str;

  if (unit === 'm') {
    // 1. Ranges in feet: e.g. "150/600 ft", "20/60 pies"
    let out = str.replace(
      /(\d+)\s*\/\s*(\d+)\s*(?:pies?|ft\.?)(?![a-zA-ZáéíóúñÁÉÍÓÚÑ])/gi,
      (_, a, b) => `${feetToMeters(parseInt(a, 10))}/${feetToMeters(parseInt(b, 10))} m`
    );
    // 2. Single values in feet: e.g. "20 ft", "10 pies"
    out = out.replace(
      /(\d+)\s*(?:pies?|ft\.?)(?![a-zA-ZáéíóúñÁÉÍÓÚÑ])/gi,
      (_, a) => `${feetToMeters(parseInt(a, 10))} m`
    );
    // 3. Compact Spanish "metros" / "metro" to clean "m" for consistency
    out = out.replace(
      /(\d+(?:[.,]\d+)?)\s*metros?(?![a-zA-ZáéíóúñÁÉÍÓÚÑ])/gi,
      (_, a) => `${a.replace('.', ',')} m`
    );
    return out;
  }

  // Default mode: 'ft'
  // 1. Ranges in meters: e.g. "45/180 m", "9/27 metros"
  let out = str.replace(
    /(\d+(?:[.,]\d+)?)\s*\/\s*(\d+(?:[.,]\d+)?)\s*(?:metros?|m)(?![a-zA-ZáéíóúñÁÉÍÓÚÑ])/gi,
    (_, a, b) => `${metersToFeet(parseLocalizedNumber(a))}/${metersToFeet(parseLocalizedNumber(b))} ft`
  );
  // 2. Single values in meters: e.g. "4,5 metros", "6 metros", "9 m"
  out = out.replace(
    /(\d+(?:[.,]\d+)?)\s*(?:metros?|m)(?![a-zA-ZáéíóúñÁÉÍÓÚÑ])/gi,
    (_, a) => `${metersToFeet(parseLocalizedNumber(a))} ft`
  );
  // 3. Normalize Spanish "pies" / "pie" / "ft." to clean "ft"
  out = out.replace(
    /(\d+)\s*\/\s*(\d+)\s*(?:pies?|ft\.?)(?![a-zA-ZáéíóúñÁÉÍÓÚÑ])/gi,
    (_, a, b) => `${a}/${b} ft`
  );
  out = out.replace(
    /(\d+)\s*(?:pies?|ft\.?)(?![a-zA-ZáéíóúñÁÉÍÓÚÑ])/gi,
    (_, a) => `${a} ft`
  );
  return out;
}
