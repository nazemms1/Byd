/** رسم جانبي مبسّط لسيدان بلون أتلانتيك بلو. */
export function CarArt({ className = "" }: { className?: string }) {
  return (
    <svg aria-hidden viewBox="0 0 640 190" className={className}>
      <defs>
        <linearGradient id="paint" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#5fa9d3" />
          <stop offset=".45" stopColor="#23719f" />
          <stop offset="1" stopColor="#0f4668" />
        </linearGradient>
      </defs>
      <ellipse cx="320" cy="174" rx="292" ry="8" fill="#04141f" opacity=".45" />
      <path
        fill="url(#paint)"
        d="M27 140c-3-17 5-28 24-34 38-12 83-18 131-21 44-31 92-47 160-47 73 0 125 14 184 44 34 3 62 7 78 15 10 6 12 22 9 39-1 8-5 12-13 12h-37a45 45 0 0 0-90 0H191a45 45 0 0 0-90 0H52c-15 0-23-3-25-8Z"
      />
      <path fill="#07202f" d="M207 85c37-25 76-37 126-38l3 38H207ZM347 47c58 0 100 10 143 33l-24 5H350l-3-38Z" />
      <path fill="none" stroke="#c9e4f3" strokeOpacity=".55" strokeWidth="2" d="M60 111c120-13 330-15 520-8" />
      <path fill="none" stroke="#07202f" strokeOpacity=".45" strokeWidth="2" d="M341 88c4 22 4 40-1 60M204 90c-7 16-5 34 6 55M480 85c5 14 0 27-13 38" />
      <path fill="#eaf6fd" d="M37 114c12-6 27-9 44-10-7 8-21 13-42 15l-2-5Z" />
      <path fill="#ff6b5e" d="M611 104c-14-3-30-4-49-4 10 6 27 9 50 9l-1-5Z" />
      {[146, 501].map((x) => (
        <g key={x} transform={`translate(${x} 147)`}>
          <circle r="35" fill="#08151d" />
          <circle r="25" fill="#c4d3dc" />
          <g stroke="#33495a" strokeWidth="5">
            {[0, 36, 72, 108, 144].map((a) => (
              <path key={a} d="M0-24V24" transform={`rotate(${a})`} />
            ))}
          </g>
          <circle r="6" fill="#33495a" />
        </g>
      ))}
    </svg>
  );
}
