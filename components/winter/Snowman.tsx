/**
 * SEASONAL: the Ghumakkar snowman, a backpacker. sceneMotion.ts moves him:
 * drag him along the snow, or tap him to make him hop and wave.
 */

export default function Snowman({ className }: { className?: string }) {
  return (
    <div className={className} data-snowman>
      <svg viewBox="0 0 120 172">
        <defs>
          <radialGradient id="winter-snowball" cx="0.36" cy="0.3" r="0.78">
            <stop offset="0" stopColor="#ffffff" />
            <stop offset="0.55" stopColor="#f2f5ff" />
            <stop offset="1" stopColor="#b9c7ef" />
          </radialGradient>
        </defs>
        <ellipse cx="62" cy="166" rx="42" ry="5" fill="#8fa0d6" opacity="0.35" data-shadow />

        <g data-body>
          <circle cx="60" cy="133" r="34" fill="url(#winter-snowball)" />

          {/* Everything above the base leans together. */}
          <g data-lean>
            {/* Backpack with a rolled mat on top */}
            <rect x="22" y="66" width="30" height="42" rx="11" fill="#6d28d9" />
            <rect x="19" y="84" width="12" height="19" rx="5" fill="#8b5cf6" />
            <rect x="20" y="57" width="28" height="11" rx="5.5" fill="#f59e0b" />
            <path d="M28 57 V68 M40 57 V68" stroke="#b45309" strokeWidth="2" />

            <path d="M80 86 L104 74 M96 78 L99 67 M97 77.5 L107 82" stroke="#6b4a35" strokeWidth="3.4" strokeLinecap="round" fill="none" data-arm />
            <circle cx="60" cy="87" r="25" fill="url(#winter-snowball)" />
            {/* Straps, buckle and buttons */}
            <path d="M46 67 Q41 86 47 107" stroke="#6d28d9" strokeWidth="5" fill="none" strokeLinecap="round" />
            <circle cx="65" cy="88" r="2.3" fill="#3b3357" />
            <circle cx="65" cy="98" r="2.3" fill="#3b3357" />

            <g data-scarf>
              <path d="M70 66 Q79 77 75 95 L84 93 Q88 76 78 63Z" fill="#7c3aed" />
              <path d="M75.6 91 L84.3 89" stroke="#c4b5fd" strokeWidth="2.4" />
            </g>

            <g data-head>
              <circle cx="60" cy="46" r="20" fill="url(#winter-snowball)" />
              <g data-face>
                <g data-eyes>
                  <circle cx="58" cy="43" r="2.5" fill="#2b2444" />
                  <circle cx="70" cy="43" r="2.5" fill="#2b2444" />
                </g>
                <path d="M64 47 L82 50.5 L64 52.500Z" fill="#f97316" />
                <path d="M55 54 Q61 60 68 56.5" stroke="#2b2444" strokeWidth="1.9" fill="none" strokeLinecap="round" />
                <circle cx="52.5" cy="51" r="3" fill="#f9a8d4" opacity="0.6" />
              </g>
              {/* Beanie */}
              <path d="M40.5 38 Q41 19 60 18.5 Q79 19 79.5 38Z" fill="#7c3aed" />
              <rect x="37.5" y="33" width="45" height="8.5" rx="4.25" fill="#a78bfa" />
              <circle cx="60" cy="17" r="6" fill="#fff" stroke="#c7d2f5" strokeWidth="0.8" />
            </g>
            <path d="M44 62 Q60 73 77 61 L79 68 Q60 80 42 69Z" fill="#8b5cf6" />
          </g>
        </g>
      </svg>
    </div>
  );
}
