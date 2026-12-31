import type { ModuleId } from '../types/navigation';

export interface ModuleTheme {
  /** Icon container soft tinted background + crisp colored icon */
  iconBg: string;
  /** Subtle solid gradient tile used for module headers & prominent icon badges */
  iconGradient: string;
  /** Accent text color */
  text: string;
  /** Soft active pill/row background in sidebar */
  activeBg: string;
  /** Active text/icon inside sidebar */
  activeText: string;
  /** Subtle hover border tint on explorer cards */
  hoverBorder: string;
  /** Progress bar fill */
  bar: string;
}

/**
 * Coordinated color identity for each of the 13 Career Desk modules.
 * Built around Royal Blue (primary), Emerald Green (secondary), Purple, and Orange accents.
 */
export const MODULE_THEMES: Record<ModuleId, ModuleTheme> = {
  dashboard: {
    iconBg: 'bg-blue-50 text-blue-600 dark:bg-blue-500/15 dark:text-blue-400',
    iconGradient: 'from-blue-600 to-indigo-600',
    text: 'text-blue-600 dark:text-blue-400',
    activeBg: 'bg-blue-50 dark:bg-blue-500/15',
    activeText: 'text-blue-700 dark:text-blue-300',
    hoverBorder: 'hover:border-blue-300 dark:hover:border-blue-500/50',
    bar: 'bg-blue-600 dark:bg-blue-500',
  },
  jobs: {
    iconBg: 'bg-indigo-50 text-indigo-600 dark:bg-indigo-500/15 dark:text-indigo-400',
    iconGradient: 'from-blue-700 to-indigo-600',
    text: 'text-indigo-600 dark:text-indigo-400',
    activeBg: 'bg-indigo-50 dark:bg-indigo-500/15',
    activeText: 'text-indigo-700 dark:text-indigo-300',
    hoverBorder: 'hover:border-indigo-300 dark:hover:border-indigo-500/50',
    bar: 'bg-indigo-600 dark:bg-indigo-400',
  },
  planner: {
    iconBg: 'bg-emerald-50 text-emerald-600 dark:bg-emerald-500/15 dark:text-emerald-400',
    iconGradient: 'from-emerald-600 to-teal-600',
    text: 'text-emerald-600 dark:text-emerald-400',
    activeBg: 'bg-emerald-50 dark:bg-emerald-500/15',
    activeText: 'text-emerald-700 dark:text-emerald-300',
    hoverBorder: 'hover:border-emerald-300 dark:hover:border-emerald-500/50',
    bar: 'bg-emerald-600 dark:bg-emerald-400',
  },
  typing: {
    iconBg: 'bg-teal-50 text-teal-600 dark:bg-teal-500/15 dark:text-teal-400',
    iconGradient: 'from-teal-600 to-emerald-600',
    text: 'text-teal-600 dark:text-teal-400',
    activeBg: 'bg-teal-50 dark:bg-teal-500/15',
    activeText: 'text-teal-700 dark:text-teal-300',
    hoverBorder: 'hover:border-teal-300 dark:hover:border-teal-500/50',
    bar: 'bg-teal-600 dark:bg-teal-400',
  },
  exams: {
    iconBg: 'bg-violet-50 text-violet-600 dark:bg-violet-500/15 dark:text-violet-400',
    iconGradient: 'from-violet-600 to-purple-600',
    text: 'text-violet-600 dark:text-violet-400',
    activeBg: 'bg-violet-50 dark:bg-violet-500/15',
    activeText: 'text-violet-700 dark:text-violet-300',
    hoverBorder: 'hover:border-violet-300 dark:hover:border-violet-500/50',
    bar: 'bg-violet-600 dark:bg-violet-400',
  },
  notes: {
    iconBg: 'bg-amber-50 text-amber-600 dark:bg-amber-500/15 dark:text-amber-400',
    iconGradient: 'from-amber-500 to-orange-500',
    text: 'text-amber-600 dark:text-amber-400',
    activeBg: 'bg-amber-50 dark:bg-amber-500/15',
    activeText: 'text-amber-700 dark:text-amber-300',
    hoverBorder: 'hover:border-amber-300 dark:hover:border-amber-500/50',
    bar: 'bg-amber-500 dark:bg-amber-400',
  },
  vault: {
    iconBg: 'bg-sky-50 text-sky-600 dark:bg-sky-500/15 dark:text-sky-400',
    iconGradient: 'from-sky-600 to-blue-600',
    text: 'text-sky-600 dark:text-sky-400',
    activeBg: 'bg-sky-50 dark:bg-sky-500/15',
    activeText: 'text-sky-700 dark:text-sky-300',
    hoverBorder: 'hover:border-sky-300 dark:hover:border-sky-500/50',
    bar: 'bg-sky-600 dark:bg-sky-400',
  },
  knowledge: {
    iconBg: 'bg-indigo-50 text-indigo-600 dark:bg-indigo-500/15 dark:text-indigo-400',
    iconGradient: 'from-indigo-600 to-violet-600',
    text: 'text-indigo-600 dark:text-indigo-400',
    activeBg: 'bg-indigo-50 dark:bg-indigo-500/15',
    activeText: 'text-indigo-700 dark:text-indigo-300',
    hoverBorder: 'hover:border-indigo-300 dark:hover:border-indigo-500/50',
    bar: 'bg-indigo-600 dark:bg-indigo-400',
  },
  assistant: {
    iconBg: 'bg-purple-50 text-purple-600 dark:bg-purple-500/15 dark:text-purple-400',
    iconGradient: 'from-purple-600 to-fuchsia-600',
    text: 'text-purple-600 dark:text-purple-400',
    activeBg: 'bg-purple-50 dark:bg-purple-500/15',
    activeText: 'text-purple-700 dark:text-purple-300',
    hoverBorder: 'hover:border-purple-300 dark:hover:border-purple-500/50',
    bar: 'bg-purple-600 dark:bg-purple-400',
  },
  progress: {
    iconBg: 'bg-emerald-50 text-emerald-600 dark:bg-emerald-500/15 dark:text-emerald-400',
    iconGradient: 'from-emerald-600 to-green-600',
    text: 'text-emerald-600 dark:text-emerald-400',
    activeBg: 'bg-emerald-50 dark:bg-emerald-500/15',
    activeText: 'text-emerald-700 dark:text-emerald-300',
    hoverBorder: 'hover:border-emerald-300 dark:hover:border-emerald-500/50',
    bar: 'bg-emerald-600 dark:bg-emerald-400',
  },
  calendar: {
    iconBg: 'bg-orange-50 text-orange-600 dark:bg-orange-500/15 dark:text-orange-400',
    iconGradient: 'from-orange-500 to-amber-500',
    text: 'text-orange-600 dark:text-orange-400',
    activeBg: 'bg-orange-50 dark:bg-orange-500/15',
    activeText: 'text-orange-700 dark:text-orange-300',
    hoverBorder: 'hover:border-orange-300 dark:hover:border-orange-500/50',
    bar: 'bg-orange-500 dark:bg-orange-400',
  },
  tools: {
    iconBg: 'bg-cyan-50 text-cyan-600 dark:bg-cyan-500/15 dark:text-cyan-400',
    iconGradient: 'from-cyan-600 to-blue-600',
    text: 'text-cyan-600 dark:text-cyan-400',
    activeBg: 'bg-cyan-50 dark:bg-cyan-500/15',
    activeText: 'text-cyan-700 dark:text-cyan-300',
    hoverBorder: 'hover:border-cyan-300 dark:hover:border-cyan-500/50',
    bar: 'bg-cyan-600 dark:bg-cyan-400',
  },
  profile: {
    iconBg: 'bg-blue-50 text-blue-600 dark:bg-blue-500/15 dark:text-blue-400',
    iconGradient: 'from-blue-600 to-sky-600',
    text: 'text-blue-600 dark:text-blue-400',
    activeBg: 'bg-blue-50 dark:bg-blue-500/15',
    activeText: 'text-blue-700 dark:text-blue-300',
    hoverBorder: 'hover:border-blue-300 dark:hover:border-blue-500/50',
    bar: 'bg-blue-600 dark:bg-blue-400',
  },
  settings: {
    iconBg: 'bg-slate-100 text-slate-600 dark:bg-slate-500/15 dark:text-slate-300',
    iconGradient: 'from-slate-600 to-slate-700',
    text: 'text-slate-600 dark:text-slate-300',
    activeBg: 'bg-slate-100 dark:bg-slate-500/15',
    activeText: 'text-slate-800 dark:text-slate-200',
    hoverBorder: 'hover:border-slate-300 dark:hover:border-slate-500/50',
    bar: 'bg-slate-600 dark:bg-slate-400',
  },
};
