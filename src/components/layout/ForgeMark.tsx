import React from 'react';

export function ForgeMark({ className }: { className?: string }) {
  return (
    <svg aria-hidden="true" focusable="false" className={className} viewBox="0 0 48 48" fill="none">
      <path d="M24 2.5 42 10v23L24 45.5 6 33V10z" fill="currentColor" fillOpacity=".07" stroke="currentColor" strokeOpacity=".45" />
      <g className="df-mark-orbit">
        <circle cx="24" cy="24" r="21.4" stroke="currentColor" strokeOpacity=".65" strokeWidth=".85" strokeDasharray="23 112" />
        <circle cx="24" cy="2.6" r="1.4" fill="var(--df-ember, #d7587a)" />
      </g>
      <path d="M10 29c7-13 12-19 25-22M14 38c11-4 17-12 24-23" stroke="currentColor" strokeWidth="1" strokeOpacity=".38" />
      <path d="M16 30v-7c-2.5-1.1-3.5-3.4-2.7-5.5.8-2 3.4-2.7 5.3-1.8 1-2.2 3-3.6 5.4-3.6s4.4 1.4 5.4 3.6c1.9-.9 4.5-.2 5.3 1.8.8 2.1-.2 4.4-2.7 5.5v7H16zm4 4h8" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" strokeLinecap="round" />
      <path className="df-mark-flare" d="M26 16l-5 10h5l-2 5 7-9h-5l2-6z" fill="var(--df-ember, #d7587a)" />
    </svg>
  );
}
