import React from 'react';

interface CardProps {
  children: React.ReactNode;
  className?: string;
  padded?: boolean;
  hoverable?: boolean;
}

/**
 * Elevated Modern Professional surface container with crisp hairline border and subtle shadow.
 */
export function Card({
  children,
  className = '',
  padded = true,
  hoverable = false,
}: CardProps) {
  return (
    <div
      className={`bg-white dark:bg-[#121B2E] border border-[#E2E8F0] dark:border-[#24324D] rounded-2xl surface-shadow transition-all duration-200 ${
        hoverable ? 'surface-shadow-hover hover:-translate-y-0.5 hover:border-[#CBD5E1] dark:hover:border-[#36496C]' : ''
      } ${padded ? 'p-4 sm:p-5 lg:p-6' : ''} ${className}`}
    >
      {children}
    </div>
  );
}
