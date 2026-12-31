import React from 'react';

const baseFieldClass =
  'w-full bg-white dark:bg-[#0E1626] text-[#0F172A] dark:text-[#F8FAFC] placeholder:text-[#64748B] dark:placeholder:text-[#7F93B0] border border-[#CBD5E1] dark:border-[#334666] rounded-xl px-3.5 text-[14px] leading-[1.5] transition-colors duration-150 focus:outline-none focus:border-[#2563EB] dark:focus:border-[#60A5FA] focus:ring-2 focus:ring-[#2563EB]/15 dark:focus:ring-[#60A5FA]/20';

interface FieldLabelProps {
  htmlFor?: string;
  label: string;
  children: React.ReactNode;
  className?: string;
}

export function Field({ htmlFor, label, children, className = '' }: FieldLabelProps) {
  return (
    <div className={`space-y-1.5 ${className}`}>
      <label
        htmlFor={htmlFor}
        className="block text-[13px] font-semibold text-[#334155] dark:text-[#CBD5E1] leading-[1.45]"
      >
        {label}
      </label>
      {children}
    </div>
  );
}

export function Input({
  className = '',
  label,
  ...props
}: React.InputHTMLAttributes<HTMLInputElement> & { label?: string }) {
  const control = <input className={`min-h-[42px] h-[42px] ${baseFieldClass} ${className}`} {...props} />;
  return label ? <Field label={label}>{control}</Field> : control;
}

export function Select({
  className = '',
  label,
  children,
  ...props
}: React.SelectHTMLAttributes<HTMLSelectElement> & { label?: string }) {
  const control = (
    <select className={`min-h-[42px] h-[42px] ${baseFieldClass} ${className}`} {...props}>
      {children}
    </select>
  );
  return label ? <Field label={label}>{control}</Field> : control;
}

export function Textarea({
  className = '',
  label,
  ...props
}: React.TextareaHTMLAttributes<HTMLTextAreaElement> & { label?: string }) {
  const control = <textarea className={`py-2.5 leading-[1.65] ${baseFieldClass} ${className}`} {...props} />;
  return label ? <Field label={label}>{control}</Field> : control;
}
