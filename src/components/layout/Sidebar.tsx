import { LogOut, PanelLeftClose, PanelLeftOpen, X } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { useAuth } from '../../context/AuthContext';
import { AUTH_TRANSLATIONS } from '../../i18n/authTranslations';
import { NAV_GROUP_ORDER, NAV_ITEMS } from '../../types/navigation';
import type { ModuleId, NavGroupId } from '../../types/navigation';
import { MODULE_THEMES } from '../../utils/moduleTheme';
import { Avatar } from '../ui/Avatar';
import { BRAND_TAGLINE, BrandLogo } from '../ui/BrandLogo';

interface SidebarProps {
  mobile?: boolean;
  onNavigate?: () => void;
}

export function Sidebar({ mobile = false, onNavigate }: SidebarProps) {
  const {
    t,
    language,
    activeModule,
    setActiveModule,
    sidebarCollapsed,
    toggleSidebarCollapsed,
  } = useApp();
  const { displayName, user, avatarUrl, signOut } = useAuth();
  const authT = AUTH_TRANSLATIONS[language];

  const collapsed = !mobile && sidebarCollapsed;

  const handleSelect = (id: ModuleId) => {
    setActiveModule(id);
    if (onNavigate) onNavigate();
  };

  return (
    <aside
      aria-label="Primary navigation"
      className={`flex flex-col h-full bg-white dark:bg-[#121B2E] border-r border-[#E2E8F0] dark:border-[#24324D] transition-[width] duration-200 ease-out ${
        mobile ? 'w-full' : collapsed ? 'w-[76px]' : 'w-[264px]'
      }`}
    >
      {/* Brand header */}
      <div
        className={`min-h-[64px] py-2.5 flex items-center shrink-0 border-b border-[#E2E8F0] dark:border-[#24324D] ${
          collapsed ? 'justify-center px-2' : 'justify-between px-4'
        }`}
      >
        <button
          type="button"
          onClick={() => handleSelect('dashboard')}
          className="flex items-center gap-2.5 min-w-0 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB]/40 rounded-xl py-0.5 cursor-pointer"
          aria-label={t.appName}
        >
          <BrandLogo size="md" />
          {!collapsed && (
            <div className="min-w-0">
              <div className="text-[15.5px] font-bold tracking-tight text-[#0F172A] dark:text-[#F8FAFC] whitespace-nowrap truncate leading-snug">
                Career Desk
              </div>
              <div className="text-[11px] font-medium text-[#64748B] dark:text-[#94A3B8] truncate leading-tight">
                {BRAND_TAGLINE[language]}
              </div>
            </div>
          )}
        </button>

        {mobile && onNavigate && (
          <button
            type="button"
            onClick={onNavigate}
            aria-label={t.common.close}
            className="h-9 w-9 rounded-xl flex items-center justify-center text-[#334155] dark:text-[#CBD5E1] hover:bg-[#EFF3FA] dark:hover:bg-[#1A263D] cursor-pointer shrink-0"
          >
            <X className="h-4 w-4" />
          </button>
        )}
      </div>

      {/* Navigation groups with crisp soft-tinted icons */}
      <nav className="flex-1 overflow-y-auto py-3 px-2.5 space-y-5">
        {NAV_GROUP_ORDER.map((groupId: NavGroupId) => {
          const items = NAV_ITEMS.filter((item) => item.group === groupId);
          return (
            <div key={groupId} className="space-y-1">
              {!collapsed ? (
                <div className="px-2.5 pb-1 text-[11.5px] font-semibold tracking-wide text-[#64748B] dark:text-[#94A3B8] whitespace-nowrap leading-[1.45]">
                  {t.navGroups[groupId]}
                </div>
              ) : (
                <div className="mx-3 my-2 h-px bg-[#E2E8F0] dark:bg-[#24324D] first:hidden" />
              )}

              {items.map((item) => {
                const Icon = item.icon;
                const active = activeModule === item.id;
                const label = t.modules[item.id].label;
                const modTheme = MODULE_THEMES[item.id];

                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => handleSelect(item.id)}
                    title={collapsed ? label : undefined}
                    aria-current={active ? 'page' : undefined}
                    className={`w-full flex items-center gap-3 rounded-xl min-h-[42px] py-1 transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB]/40 cursor-pointer group ${
                      collapsed ? 'justify-center px-0' : 'px-2.5'
                    } ${
                      active
                        ? `${modTheme.activeBg} ${modTheme.activeText} font-semibold`
                        : 'text-[#334155] dark:text-[#CBD5E1] hover:bg-[#F1F5FD] dark:hover:bg-[#1A263D] hover:text-[#0F172A] dark:hover:text-[#F8FAFC]'
                    }`}
                  >
                    <span
                      className={`h-8 w-8 rounded-lg flex items-center justify-center shrink-0 transition-colors duration-150 ${
                        active
                          ? 'bg-[#2563EB] text-white dark:bg-[#3B82F6]'
                          : modTheme.iconBg
                      }`}
                    >
                      <Icon className="h-[17px] w-[17px]" strokeWidth={2} />
                    </span>
                    {!collapsed && (
                      <span className="text-[14px] leading-[1.5] py-0.5 whitespace-nowrap truncate">
                        {label}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          );
        })}
      </nav>

      {/* Bottom profile + logout + collapse toggle */}
      <div className="border-t border-[#E2E8F0] dark:border-[#24324D] p-2.5 space-y-1 shrink-0 pb-[calc(0.625rem+env(safe-area-inset-bottom))] lg:pb-2.5">
        <button
          type="button"
          onClick={() => handleSelect('profile')}
          title={collapsed ? displayName : undefined}
          className={`w-full flex items-center gap-2.5 rounded-xl p-1.5 hover:bg-[#F1F5FD] dark:hover:bg-[#1A263D] transition-colors duration-150 text-left cursor-pointer ${
            collapsed ? 'justify-center' : ''
          }`}
        >
          <Avatar src={avatarUrl} name={displayName} size="sm" />
          {!collapsed && (
            <div className="min-w-0 flex-1">
              <div className="text-[13.5px] font-semibold text-[#0F172A] dark:text-[#F8FAFC] leading-[1.45] truncate">
                {displayName}
              </div>
              <div className="text-[11.5px] text-[#64748B] dark:text-[#94A3B8] leading-[1.4] truncate">
                {user?.email ?? ''}
              </div>
            </div>
          )}
        </button>

        <button
          type="button"
          onClick={() => {
            void signOut();
            if (onNavigate) onNavigate();
          }}
          aria-label={authT.logoutBtn}
          title={collapsed ? authT.logoutBtn : undefined}
          className={`w-full flex items-center gap-2.5 h-10 rounded-xl text-[13px] font-semibold text-rose-700 dark:text-rose-300 hover:bg-rose-50 dark:hover:bg-rose-500/15 transition-colors duration-150 cursor-pointer ${
            collapsed ? 'justify-center px-0' : 'px-2.5'
          }`}
        >
          <LogOut className="h-4 w-4 shrink-0" />
          {!collapsed && <span className="whitespace-nowrap truncate">{authT.logoutBtn}</span>}
        </button>

        {!mobile && (
          <button
            type="button"
            onClick={toggleSidebarCollapsed}
            aria-label={collapsed ? t.common.expandSidebar : t.common.collapseSidebar}
            title={collapsed ? t.common.expandSidebar : t.common.collapseSidebar}
            className={`w-full flex items-center gap-2.5 h-10 rounded-xl text-[13px] font-medium text-[#475569] dark:text-[#CBD5E1] hover:bg-[#F1F5FD] dark:hover:bg-[#1A263D] hover:text-[#0F172A] dark:hover:text-[#F8FAFC] transition-colors duration-150 cursor-pointer ${
              collapsed ? 'justify-center px-0' : 'px-2.5'
            }`}
          >
            {collapsed ? (
              <PanelLeftOpen className="h-4 w-4 shrink-0" />
            ) : (
              <>
                <PanelLeftClose className="h-4 w-4 shrink-0" />
                <span className="whitespace-nowrap truncate">{t.common.collapseSidebar}</span>
              </>
            )}
          </button>
        )}
      </div>
    </aside>
  );
}
