// The Exploded View mark: a database cylinder pulled apart into its layers.
// The amber layer is the one being studied; dashed leaders are drawing guides.
export default function Mark({ size = 24 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" aria-hidden="true" className="brand-mark">
      <g fill="none" strokeWidth="3.2" strokeLinecap="round">
        <ellipse cx="32" cy="13" rx="17" ry="5.5" stroke="var(--cyan)" />
        <path d="M15 13v6c0 3 7.6 5.5 17 5.5s17-2.5 17-5.5v-6" stroke="var(--cyan)" />
        <path d="M15 31c0 3 7.6 5.5 17 5.5S49 34 49 31M15 31v6c0 3 7.6 5.5 17 5.5s17-2.5 17-5.5v-6" stroke="var(--amber)" />
        <path d="M15 49c0 3 7.6 5.5 17 5.5S49 52 49 49M15 49v4c0 3 7.6 5.5 17 5.5s17-2.5 17-5.5v-4" stroke="var(--line-3)" />
      </g>
      <path d="M7 13v40M57 13v40" stroke="var(--line-3)" strokeWidth="1.6" strokeDasharray="2 3" />
    </svg>
  )
}
