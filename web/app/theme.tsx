'use client';
import { useEffect, useState } from 'react';

export function ThemeSwitch() {
  const [day, setDay] = useState(false);
  useEffect(() => {
    try {
      const value = localStorage.getItem('shelf-theme') === 'day';
      document.documentElement.dataset.theme = value ? 'day' : 'night';
      setDay(value);
    } catch { /* Storage may be unavailable. */ }
  }, []);
  return <button id="theme-toggle" type="button" onClick={() => {
    const theme = day ? 'night' : 'day';
    document.documentElement.dataset.theme = theme;
    setDay(!day);
    try { localStorage.setItem('shelf-theme', theme); } catch { /* Storage is optional. */ }
  }}>{day ? '切换夜间' : '切换日间'}</button>;
}
