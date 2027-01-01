export const BRAND_TAGLINE = {
  bn: 'চাকরি, পড়াশোনা ও ক্যারিয়ার প্রস্তুতির এক ঠিকানা।',
  en: 'One workspace for jobs, study & career prep.',
} as const;

interface BrandLogoProps {
  size?: 'sm' | 'md' | 'lg';
  className?: string;
}

const SIZE_BOX: Record<'sm' | 'md' | 'lg', string> = {
  sm: 'h-8 w-8 rounded-lg',
  md: 'h-9 w-9 rounded-xl',
  lg: 'h-12 w-12 rounded-2xl',
};

const SIZE_SVG: Record<'sm' | 'md' | 'lg', number> = {
  sm: 18,
  md: 20,
  lg: 26,
};

/**
 * Clean geometric brand mark representing Career Desk (structured desk/briefcase + upward productivity check).
 */
export function BrandLogo({ size = 'md', className = '' }: BrandLogoProps) {
  const px = SIZE_SVG[size];
  return (
    <span
      className={`${SIZE_BOX[size]} bg-[#2563EB] dark:bg-[#3B82F6] text-white flex items-center justify-center shrink-0 shadow-xs ${className}`}
      aria-hidden="true"
    >
      <svg
        width={px}
        height={px}
        viewBox="0 0 24 24"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
      >
        {/* Top briefcase handle */}
        <path
          d="M9 6.2V5C9 4.17 9.67 3.5 10.5 3.5H13.5C14.33 3.5 15 4.17 15 5V6.2"
          stroke="white"
          strokeWidth="1.9"
          strokeLinecap="round"
        />
        {/* Structured desk / portfolio body */}
        <rect
          x="3.5"
          y="6.5"
          width="17"
          height="13.5"
          rx="3"
          stroke="white"
          strokeWidth="1.9"
        />
        {/* Emerald productivity check / upward progress */}
        <path
          d="M8 13.5L10.8 16L16.2 10.4"
          stroke="#6EE7B7"
          strokeWidth="2.1"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
    </span>
  );
}
