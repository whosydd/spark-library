import { Link } from '@tanstack/react-router'

export function BrandLockup({ footer = false }: { footer?: boolean }) {
  return (
    <Link className={footer ? 'brand footer-brand' : 'brand'} to="/" aria-label={footer ? undefined : 'SparkDot 首页'}>
      <span className="brand-mark" aria-hidden="true">
        <SparkIcon />
      </span>
      <span className="brand-name">
        Spark<span>Dot</span>
      </span>
    </Link>
  )
}

export function SparkIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path d="M12 2.5 14.2 9.8 21.5 12l-7.3 2.2L12 21.5l-2.2-7.3L2.5 12l7.3-2.2L12 2.5Z" fill="currentColor" />
      <path d="m19 2 .9 2.1L22 5l-2.1.9L19 8l-.9-2.1L16 5l2.1-.9L19 2Z" fill="currentColor" opacity=".6" />
    </svg>
  )
}
