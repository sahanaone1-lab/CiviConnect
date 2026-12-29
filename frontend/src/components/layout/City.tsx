export function City() {
  return (
    <div className="city" aria-hidden="true">
      <img src="/city.png" alt="" fetchPriority="high" />
      <svg preserveAspectRatio="none" viewBox="0 0 1672 941" fill="none">
        <g className="clouds" fill="white" opacity=".72">
          <path d="M234 315q18-7 47-7q22-28 47-8q22-6 36 9l60 6z" />
          <path d="M1250 195q30-7 60-8q18-20 39-8q26-35 57 3l48 12z" />
        </g>
        <g
          className="birds"
          stroke="var(--pine)"
          strokeWidth="3"
          strokeLinecap="round"
        >
          <path
            transform="translate(-90 -35)"
            d="M323 210q11-2 18 8q3-12 17-15m-73 40q9-1 13 5q4-9 12-10m53 18q8 0 11 6q2-9 11-10"
          />
          <path
            transform="translate(0 -80)"
            d="M1326 335q13-4 19 7q4-12 15-14m24-25q10-1 14 8q4-9 13-11"
          />
        </g>
        <g className="leaves" fill="var(--jade)">
          <path d="M1432 439q-19 1-20 17q16-1 20-17M230 416q15 1 17 13q-13 0-17-13M1390 466q-13 2-15 10q11 0 15-10" />
        </g>
        <g className="canopy" fill="var(--pine)">
          <path d="M1674 406q-35 35-92 37 52 1 92-26z" />
          <path d="M1628 432q-23-28-45-20 5 23 45 20m-15 8q-28 2-36 25 27-2 36-25m-20 3q-27-18-43-3 22 14 43 3m62-20q-7 24-23 29 0-17 23-29" />
        </g>
      </svg>
    </div>
  )
}
