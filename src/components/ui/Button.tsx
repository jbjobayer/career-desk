import React from 'react';

type ButtonVariant = 'primary' | 'secondary' | 'emerald' | 'ghost' | 'danger';
type ButtonSize = 'sm' | 'md' | 'icon';

interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  icon?: React.ReactNode;
}

const variantClasses: Record<ButtonVariant, string> = {
  primary:
    'bg-[#2563EB] text-white border border-[#1D4ED8]/20 shadow-xs hover:bg-[#1D4ED8] active:scale-[0.99] dark:bg-[#3B82F6] dark:hover:bg-[#2563EB] dark:border-blue-400/20 font-semibold',
  emerald:
    'bg-[#059669] text-white border border-[#047857]/20 shadow-xs hover:bg-[#047857] active:scale-[0.99] dark:bg-[#10B981] dark:hover:bg-[#059669] dark:text-[#042F2E] font-semibold',
  secondary:
    'bg-white text-[#0F172A] border border-[#CBD5E1] shadow-2xs hover:bg-[#F1F5FD] hover:border-[#94A3B8] active:scale-[0.99] dark:bg-[#1A263D] dark:text-[#F1F5F9] dark:border-[#36496C] dark:hover:bg-[#233252] font-semibold',
  ghost:
    'bg-transparent text-[#334155] hover:bg-[#EBF1FA] hover:text-[#0F172A] dark:text-[#CBD5E1] dark:hover:bg-[#1A263D] dark:hover:text-[#F8FAFC] font-medium',
  danger:
    'bg-rose-50/80 text-[#B91C1C] border border-rose-200 hover:bg-rose-100/80 active:scale-[0.99] dark:bg-rose-950/35 dark:text-[#FCA5A5] dark:border-rose-700/60 dark:hover:bg-rose-900/50 font-semibold',
};

const sizeClasses: Record<ButtonSize, string> = {
  sm: 'min-h-[38px] px-3.5 py-1.5 text-[13px] leading-[1.45] rounded-xl gap-1.5',
  md: 'min-h-[42px] px-4 py-2 text-[14px] leading-[1.5] rounded-xl gap-2',
  icon: 'h-10 w-10 rounded-xl justify-center shrink-0',
};

export function Button({
  variant = 'secondary',
  size = 'md',
  className = '',
  type = 'button',
  icon,
  children,
  ...props
}: ButtonProps) {
  return (
    <button
      type={type}
      className={`inline-flex items-center whitespace-nowrap shrink-0 transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB]/40 dark:focus-visible:ring-[#60A5FA]/50 disabled:opacity-50 disabled:pointer-events-none cursor-pointer ${variantClasses[variant]} ${sizeClasses[size]} ${className}`}
      {...props}
    >
      {icon}
      {children}
    </button>
  );
}
