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
    'bg-gradient-to-r from-[#2563EB] to-[#1D4ED8] text-white border border-blue-700/20 shadow-sm shadow-blue-600/25 hover:from-[#1D4ED8] hover:to-[#1E40AF] active:scale-[0.98] dark:from-[#3B82F6] dark:to-[#2563EB] dark:border-blue-400/25 dark:text-white dark:shadow-blue-500/25 font-semibold',
  emerald:
    'bg-gradient-to-r from-[#059669] to-[#047857] text-white border border-emerald-700/20 shadow-sm shadow-emerald-600/25 hover:from-[#047857] hover:to-[#065F46] active:scale-[0.98] dark:from-[#10B981] dark:to-[#059669] dark:text-[#042F2E] font-semibold',
  secondary:
    'bg-white text-[#0F172A] border border-[#C5D1E3] shadow-xs hover:bg-[#EFF4FC] hover:border-[#9FB3D1] active:scale-[0.98] dark:bg-[#1B2740] dark:text-[#F1F5F9] dark:border-[#374B6D] dark:hover:bg-[#243454] font-semibold',
  ghost:
    'bg-transparent text-[#334155] hover:bg-[#E7EEF9] hover:text-[#0F172A] dark:text-[#CBD5E1] dark:hover:bg-[#1B2740] dark:hover:text-[#F8FAFC] font-medium',
  danger:
    'bg-rose-50/70 text-[#B91C1C] border border-[#FCA5A5] hover:bg-[#FEE2E2] active:scale-[0.98] dark:bg-rose-950/35 dark:text-[#FCA5A5] dark:border-rose-700/70 dark:hover:bg-rose-900/50 font-semibold',
};

const sizeClasses: Record<ButtonSize, string> = {
  sm: 'min-h-[38px] px-3.5 py-1.5 text-[13px] leading-[1.4] rounded-xl gap-1.5',
  md: 'min-h-[42px] px-4 py-2 text-[14px] leading-[1.45] rounded-xl gap-2',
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
      className={`inline-flex items-center whitespace-nowrap shrink-0 transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB]/45 dark:focus-visible:ring-[#60A5FA]/55 disabled:opacity-50 disabled:pointer-events-none cursor-pointer ${variantClasses[variant]} ${sizeClasses[size]} ${className}`}
      {...props}
    >
      {icon}
      {children}
    </button>
  );
}
