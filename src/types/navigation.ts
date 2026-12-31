import {
  LayoutDashboard,
  Briefcase,
  BookOpenCheck,
  Keyboard,
  FileQuestion,
  NotebookPen,
  FolderLock,
  Library,
  Sparkles,
  BarChart3,
  CalendarDays,
  UserCircle,
  Settings,
  Wrench,
  type LucideIcon,
} from 'lucide-react';

export type ModuleId =
  | 'dashboard'
  | 'jobs'
  | 'planner'
  | 'typing'
  | 'exams'
  | 'notes'
  | 'vault'
  | 'knowledge'
  | 'assistant'
  | 'progress'
  | 'calendar'
  | 'tools'
  | 'profile'
  | 'settings';

export type NavGroupId = 'workspace' | 'preparation' | 'archive' | 'account';

export interface NavItemConfig {
  id: ModuleId;
  group: NavGroupId;
  icon: LucideIcon;
  mobilePrimary?: boolean;
}

export const NAV_ITEMS: NavItemConfig[] = [
  { id: 'dashboard', group: 'workspace', icon: LayoutDashboard, mobilePrimary: true },
  { id: 'jobs', group: 'workspace', icon: Briefcase, mobilePrimary: true },
  { id: 'planner', group: 'workspace', icon: BookOpenCheck, mobilePrimary: true },
  { id: 'calendar', group: 'workspace', icon: CalendarDays, mobilePrimary: true },

  { id: 'typing', group: 'preparation', icon: Keyboard },
  { id: 'exams', group: 'preparation', icon: FileQuestion },
  { id: 'assistant', group: 'preparation', icon: Sparkles },
  { id: 'progress', group: 'preparation', icon: BarChart3 },
  { id: 'tools', group: 'preparation', icon: Wrench },

  { id: 'notes', group: 'archive', icon: NotebookPen },
  { id: 'vault', group: 'archive', icon: FolderLock },
  { id: 'knowledge', group: 'archive', icon: Library },

  { id: 'profile', group: 'account', icon: UserCircle },
  { id: 'settings', group: 'account', icon: Settings },
];

export const NAV_GROUP_ORDER: NavGroupId[] = [
  'workspace',
  'preparation',
  'archive',
  'account',
];
