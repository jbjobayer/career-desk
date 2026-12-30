import React from 'react';

interface CardProps {
  children: React.ReactNode;
  className?: string;
  padded?: boolean;
  hoverable?: boolean;
}

/**
 * Elevated modern surface container with soft shadow, rounded corners, and crisp hairline border.
 */
export function Card({
  children,
  className = '',
  padded = true,
  hoverable = false,
}: CardProps) {
  return (
    <div
      className={`bg-white dark:bg-[#131C2E] border border-[#DDE4F0] dark:border-[#273651] rounded-2xl surface-shadow transition-all duration-200 ${
        hoverable ? 'surface-shadow-hover hover:-translate-y-0.5 hover:border-[#C5D1E3] dark:hover:border-[#374B6D]' : ''
      } ${padded ? 'p-4 sm:p-5 lg:p-6' : ''} ${className}`}
    >
      {children}
    </div>
  );
}
