import React from 'react';

// All graphics are drawn in code (SVG), so they stay sharp on any screen and load instantly.

export function ChanakyaMark({ size = 32 }) {
  return (
    <svg viewBox="0 0 40 40" width={size} height={size} role="img" aria-label="Chanakya logo">
      <rect width="40" height="40" rx="11" fill="#11153A" />
      <circle cx="20" cy="20" r="12" fill="none" stroke="#F5A524" strokeWidth="1.8" />
      <path d="M25 14.6A8.2 8.2 0 1 0 25 25.4" fill="none" stroke="#fff" strokeWidth="2.8" strokeLinecap="round" />
      <circle cx="20" cy="20" r="1.9" fill="#F5A524" />
    </svg>
  );
}

// A compass-style ring pattern used as a quiet background on dark panels.
export function CompassPattern({ className = '' }) {
  const ticks = Array.from({ length: 72 }, (_, i) => i);
  return (
    <svg viewBox="-200 -200 400 400" className={className} aria-hidden="true" fill="none" stroke="currentColor">
      <circle r="190" strokeWidth="1" />
      <circle r="150" strokeWidth="1" />
      <circle r="104" strokeWidth="1" strokeDasharray="2 6" />
      <circle r="58" strokeWidth="1" />
      {ticks.map((i) => {
        const long = i % 6 === 0;
        return (
          <line key={i} x1="0" y1={-190} x2="0" y2={long ? -172 : -181} strokeWidth={long ? 1.6 : 1}
            transform={`rotate(${i * 5})`} />
        );
      })}
      <path d="M0 -150 L14 0 L0 150 L-14 0 Z" strokeWidth="1" />
      <path d="M-150 0 L0 14 L150 0 L0 -14 Z" strokeWidth="1" />
      <circle r="4" fill="currentColor" stroke="none" />
    </svg>
  );
}

export function Ring({ pct, size = 96, stroke = 11, color = '#12A594', track = '#E0E4FF', label, textColor = '#11153A' }) {
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  return (
    <svg viewBox={`0 0 ${size} ${size}`} width={size} height={size} role="img" aria-label={`${label || 'Progress'} ${pct}%`}>
      <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke={track} strokeWidth={stroke} />
      <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke={color} strokeWidth={stroke} strokeLinecap="round"
        strokeDasharray={`${(c * pct) / 100} ${c}`} transform={`rotate(-90 ${size / 2} ${size / 2})`} />
      <text x="50%" y="50%" textAnchor="middle" dominantBaseline="central" fontSize={size * 0.24} fontWeight="700" fill={textColor}
        style={{ fontFamily: 'var(--font-display)' }}>{pct}%</text>
    </svg>
  );
}

export function Bars({ items }) {
  return (
    <div className="space-y-2.5">
      {items.map((b) => (
        <div key={b.name}>
          <div className="mb-1 flex justify-between text-xs font-medium text-slate-600">
            <span>{b.name}</span>
            <span className="tabular-nums">{b.pct}%</span>
          </div>
          <div className="h-2 overflow-hidden rounded-full bg-indigo-100">
            <div className="h-full rounded-full" style={{ width: `${b.pct}%`, background: b.pct < 75 ? '#F5A524' : '#12A594' }} />
          </div>
        </div>
      ))}
    </div>
  );
}

export function HeroScene({ className = '' }) {
  return (
    <svg viewBox="0 0 560 520" className={className} role="img"
      aria-label="Illustration of the Chanakya dashboard showing attendance, with a WhatsApp chat on a phone">
      <defs>
        <filter id="sh" x="-20%" y="-20%" width="140%" height="150%">
          <feDropShadow dx="0" dy="14" stdDeviation="16" floodColor="#05062a" floodOpacity="0.35" />
        </filter>
        <linearGradient id="glow" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#6F7DE0" stopOpacity="0.55" />
          <stop offset="1" stopColor="#F5A524" stopOpacity="0.25" />
        </linearGradient>
      </defs>

      <circle cx="290" cy="270" r="230" fill="url(#glow)" />
      <g stroke="#fff" strokeOpacity="0.16" fill="none">
        <circle cx="290" cy="270" r="250" />
        <circle cx="290" cy="270" r="200" strokeDasharray="3 8" />
      </g>

      {/* Dashboard card */}
      <g filter="url(#sh)">
        <rect x="24" y="62" width="368" height="330" rx="22" fill="#fff" />
      </g>
      <rect x="24" y="62" width="368" height="46" rx="22" fill="#EEF0FF" />
      <rect x="24" y="86" width="368" height="22" fill="#EEF0FF" />
      <circle cx="50" cy="85" r="5" fill="#F5A524" />
      <circle cx="68" cy="85" r="5" fill="#C3CAFF" />
      <circle cx="86" cy="85" r="5" fill="#C3CAFF" />
      <text x="116" y="89" fontSize="12" fontWeight="600" fill="#2D3687" style={{ fontFamily: 'var(--font-body)' }}>Your semester</text>

      <g transform="translate(48 128)">
        <circle cx="48" cy="48" r="40" fill="none" stroke="#E0E4FF" strokeWidth="11" />
        <circle cx="48" cy="48" r="40" fill="none" stroke="#12A594" strokeWidth="11" strokeLinecap="round"
          strokeDasharray="206 252" transform="rotate(-90 48 48)" />
        <text x="48" y="46" textAnchor="middle" fontSize="22" fontWeight="700" fill="#11153A" style={{ fontFamily: 'var(--font-display)' }}>82%</text>
        <text x="48" y="64" textAnchor="middle" fontSize="9.5" fill="#64748B" style={{ fontFamily: 'var(--font-body)' }}>attendance</text>
      </g>

      <g transform="translate(166 138)" style={{ fontFamily: 'var(--font-body)' }} fontSize="11" fill="#475569">
        <text y="0">DSA</text><rect x="44" y="-9" width="150" height="9" rx="4.5" fill="#E0E4FF" /><rect x="44" y="-9" width="132" height="9" rx="4.5" fill="#12A594" />
        <text y="30">DBMS</text><rect x="44" y="21" width="150" height="9" rx="4.5" fill="#E0E4FF" /><rect x="44" y="21" width="96" height="9" rx="4.5" fill="#F5A524" />
        <text y="60">OS</text><rect x="44" y="51" width="150" height="9" rx="4.5" fill="#E0E4FF" /><rect x="44" y="51" width="140" height="9" rx="4.5" fill="#12A594" />
        <text y="90">CN</text><rect x="44" y="81" width="150" height="9" rx="4.5" fill="#E0E4FF" /><rect x="44" y="81" width="118" height="9" rx="4.5" fill="#12A594" />
      </g>

      <g transform="translate(48 258)" style={{ fontFamily: 'var(--font-body)' }}>
        <text fontSize="11" fontWeight="700" fill="#11153A">Coming up</text>
        <rect y="14" width="320" height="40" rx="12" fill="#F6F5FB" />
        <circle cx="20" cy="34" r="6" fill="#F5A524" />
        <text x="36" y="31" fontSize="11.5" fontWeight="600" fill="#11153A">DBMS lab record</text>
        <text x="36" y="45" fontSize="10" fill="#64748B">Due Friday</text>
        <rect y="62" width="320" height="40" rx="12" fill="#F6F5FB" />
        <circle cx="20" cy="82" r="6" fill="#E0566B" />
        <text x="36" y="79" fontSize="11.5" fontWeight="600" fill="#11153A">Computer Networks exam</text>
        <text x="36" y="93" fontSize="10" fill="#64748B">In 5 days</text>
      </g>

      {/* Phone */}
      <g filter="url(#sh)">
        <rect x="352" y="150" width="190" height="340" rx="32" fill="#11153A" />
      </g>
      <rect x="362" y="160" width="170" height="320" rx="24" fill="#ECE5DD" />
      <path d="M386 160h122a24 24 0 0 1 24 24v6H362v-6a24 24 0 0 1 24-24z" fill="#0F7A6B" />
      <circle cx="384" cy="186" r="11" fill="#F5A524" />
      <text x="384" y="190" textAnchor="middle" fontSize="11" fontWeight="700" fill="#11153A">C</text>
      <text x="402" y="185" fontSize="11" fontWeight="700" fill="#fff" style={{ fontFamily: 'var(--font-body)' }}>Chanakya</text>
      <text x="402" y="197" fontSize="8.5" fill="#CFF1EA" style={{ fontFamily: 'var(--font-body)' }}>online</text>

      <g style={{ fontFamily: 'var(--font-body)' }} fontSize="10.5">
        <rect x="428" y="222" width="96" height="40" rx="10" fill="#DCF8C6" />
        <text x="437" y="238" fill="#1f2937">Attended DSA</text>
        <text x="437" y="252" fill="#1f2937">class today</text>

        <rect x="372" y="278" width="130" height="54" rx="10" fill="#fff" />
        <text x="381" y="294" fill="#1f2937">Marked DSA present</text>
        <text x="381" y="308" fill="#1f2937">for today. Attendance</text>
        <text x="381" y="322" fill="#0F7A6B" fontWeight="700">now 82%</text>

        <rect x="418" y="348" width="106" height="40" rx="10" fill="#DCF8C6" />
        <text x="427" y="364" fill="#1f2937">Add DBMS quiz</text>
        <text x="427" y="378" fill="#1f2937">on Friday</text>

        <rect x="372" y="402" width="130" height="40" rx="10" fill="#fff" />
        <text x="381" y="418" fill="#1f2937">Done. Added to your</text>
        <text x="381" y="432" fill="#1f2937">deadlines.</text>
      </g>

      {/* Floating chips */}
      <g transform="translate(30 20)">
        <g className="float-a">
          <rect width="176" height="34" rx="17" fill="#fff" filter="url(#sh)" />
          <circle cx="18" cy="17" r="9" fill="#12A594" />
          <path d="M13.5 17.2l3.2 3.1 5.8-6" stroke="#fff" strokeWidth="2" fill="none" strokeLinecap="round" strokeLinejoin="round" />
          <text x="34" y="21" fontSize="11" fontWeight="600" fill="#11153A" style={{ fontFamily: 'var(--font-body)' }}>DSA marked present</text>
        </g>
      </g>
      <g transform="translate(206 412)">
        <g className="float-b">
          <rect width="190" height="34" rx="17" fill="#FFF3D6" stroke="#F5A524" />
          <circle cx="18" cy="17" r="9" fill="#F5A524" />
          <text x="18" y="21" textAnchor="middle" fontSize="12" fontWeight="800" fill="#11153A">!</text>
          <text x="34" y="21" fontSize="10.5" fontWeight="600" fill="#6B4A00" style={{ fontFamily: 'var(--font-body)' }}>CN exam: notes missing</text>
        </g>
      </g>
    </svg>
  );
}
