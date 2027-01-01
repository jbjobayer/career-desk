export const BRAND_TAGLINE = {
  bn: 'চাকরি, পড়াশোনা ও ক্যারিয়ার প্রস্তুতির এক ঠিকানা।',
  en: 'One workspace for jobs, study & career prep.',
} as const;

interface BrandLogoProps {
  size?: 'sm' | 'md' | 'lg' | 'xl';
  variant?: 'mark' | 'full';
  className?: string;
}

interface BrandWordmarkProps {
  className?: string;
}

const MARK_SIZE_CLASS: Record<'sm' | 'md' | 'lg' | 'xl', string> = {
  sm: 'h-8 w-8',
  md: 'h-9 w-9',
  lg: 'h-14 w-14',
  xl: 'h-20 w-20 sm:h-24 sm:w-24',
};

const FULL_MARK_SIZE_CLASS: Record<'sm' | 'md' | 'lg' | 'xl', string> = {
  sm: 'h-10 w-10',
  md: 'h-14 w-14',
  lg: 'h-[76px] w-[76px] sm:h-[84px] sm:w-[84px]',
  xl: 'h-24 w-24 sm:h-28 sm:w-28',
};

const FULL_WORD_TEXT_CLASS: Record<'sm' | 'md' | 'lg' | 'xl', string> = {
  sm: 'text-[13px]',
  md: 'text-[15px]',
  lg: 'text-[18px] sm:text-[19px]',
  xl: 'text-[21px] sm:text-[23px]',
};

/**
 * Single-line Career Desk wordmark with Navy Blue "Career" and Royal Blue "Desk".
 */
export function BrandWordmark({ className = '' }: BrandWordmarkProps) {
  return (
    <span className={`inline-flex items-baseline gap-1 font-extrabold tracking-tight whitespace-nowrap ${className}`}>
      <span className="text-[#001B5E] dark:text-[#F8FAFC]">Career</span>
      <span className="text-[#005CE6] dark:text-[#60A5FA]">Desk</span>
    </span>
  );
}

/**
 * Official Career Desk brand logo:
 * - variant="mark": Compact C + Graduation Cap + Person + Green Check emblem (Header, Sidebar, Collapsed Nav)
 * - variant="full": Emblem centered above single-line "Career Desk" wordmark (Auth, Splash)
 */
export function BrandLogo({
  size = 'md',
  variant = 'mark',
  className = '',
}: BrandLogoProps) {
  if (variant === 'full') {
    return (
      <div
        className={`inline-flex flex-col items-center select-none ${className}`}
      >
        <div className="rounded-2xl dark:bg-white dark:p-2 dark:shadow-sm transition-colors">
          <img
            src="/career-desk-mark.png"
            alt="Career Desk"
            className={`${FULL_MARK_SIZE_CLASS[size]} aspect-square object-contain shrink-0 block`}
          />
        </div>
        <div className="mt-1.5 flex items-center justify-center gap-2">
          <span
            aria-hidden="true"
            className="h-[2px] w-5 sm:w-7 rounded-full bg-gradient-to-r from-transparent to-[#002B7A] dark:to-[#60A5FA]"
          />
          <BrandWordmark className={`${FULL_WORD_TEXT_CLASS[size]} leading-none`} />
          <span
            aria-hidden="true"
            className="h-[2px] w-5 sm:w-7 rounded-full bg-gradient-to-l from-transparent to-[#005CE6] dark:to-[#60A5FA]"
          />
        </div>
      </div>
    );
  }

  return (
    <span
      className={`inline-flex items-center justify-center shrink-0 rounded-xl dark:bg-white dark:p-1 dark:shadow-xs ${className}`}
    >
      <img
        src="/career-desk-mark.png"
        alt="Career Desk"
        className={`${MARK_SIZE_CLASS[size]} aspect-square object-contain shrink-0 block`}
      />
    </span>
  );
}
