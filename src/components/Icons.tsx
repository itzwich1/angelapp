import type { SVGProps } from 'react'

const base = (size: number): SVGProps<SVGSVGElement> => ({
  width: size,
  height: size,
  viewBox: '0 0 24 24',
  fill: 'none',
  stroke: 'currentColor',
  strokeWidth: 1.5,
  strokeLinecap: 'round',
  strokeLinejoin: 'round',
  'aria-hidden': true,
})

export const HomeIcon = ({ size = 22 }) => (
  <svg {...base(size)}><path d="M4 11l8-6 8 6v9h-5v-6h-6v6H4z" /></svg>
)
export const CameraIcon = ({ size = 22 }) => (
  <svg {...base(size)}><path d="M4 8h3l2-3h6l2 3h3v11H4z" /><circle cx="12" cy="13" r="3.5" /></svg>
)
export const FishIcon = ({ size = 22 }) => (
  <svg {...base(size)}>
    <path d="M3 12c3-4.5 8-5.5 12-3 1.5.9 2.6 1.9 3.5 3-.9 1.1-2 2.1-3.5 3-4 2.5-9 1.5-12-3z" />
    <path d="M18.5 12L21 9v6z" />
    <circle cx="7.5" cy="11.3" r=".6" />
  </svg>
)
export const CupIcon = ({ size = 22 }) => (
  <svg {...base(size)}>
    <path d="M7 4h10v6a5 5 0 0 1-10 0z" />
    <path d="M7 6H4v1.5A3.5 3.5 0 0 0 7.5 11M17 6h3v1.5a3.5 3.5 0 0 1-3.5 3.5M12 15v4M8.5 20h7" />
  </svg>
)
export const UserIcon = ({ size = 20 }) => (
  <svg {...base(size)}><circle cx="12" cy="8.5" r="3.5" /><path d="M5 20c.8-3.8 3.5-5.5 7-5.5s6.2 1.7 7 5.5" /></svg>
)
export const FriendsIcon = ({ size = 22 }) => (
  <svg {...base(size)}>
    <circle cx="9" cy="8.5" r="3.5" />
    <path d="M2.5 19.5c.7-3.6 3.2-5.2 6.5-5.2s5.8 1.6 6.5 5.2M16 5.3a3.5 3.5 0 0 1 0 6.4M18.2 14.8c1.8.8 2.9 2.3 3.3 4.7" />
  </svg>
)
export const LockIcon = ({ size = 18 }) => (
  <svg {...base(size)}><path d="M6 11h12v9H6zM8.5 11V8a3.5 3.5 0 0 1 7 0v3" /></svg>
)
export const PlusIcon = ({ size = 20 }) => (
  <svg {...base(size)}><path d="M12 5v14M5 12h14" /></svg>
)
export const PinIcon = ({ size = 16 }) => (
  <svg {...base(size)}><path d="M12 21s-7-6.2-7-11.5A7 7 0 0 1 19 9.5C19 14.8 12 21 12 21z" /><circle cx="12" cy="9.5" r="2.5" /></svg>
)
export const CloseIcon = ({ size = 20 }) => (
  <svg {...base(size)}><path d="M6 6l12 12M18 6L6 18" /></svg>
)
export const BackIcon = ({ size = 16 }) => (
  <svg {...base(size)}><path d="M15 5l-7 7 7 7" /></svg>
)
export const ChevronDownIcon = ({ size = 16 }) => (
  <svg {...base(size)}><path d="M6 9l6 6 6-6" /></svg>
)
export const ChevronRightIcon = ({ size = 16 }) => (
  <svg {...base(size)}><path d="M9 6l6 6-6 6" /></svg>
)
export const GalleryIcon = ({ size = 22 }) => (
  <svg {...base(size)}><rect x="4" y="5" width="16" height="14" rx="1.5" /><circle cx="9" cy="10" r="1.5" /><path d="M4 17l5-4 3 2.5 3.5-3.5 4.5 4" /></svg>
)
