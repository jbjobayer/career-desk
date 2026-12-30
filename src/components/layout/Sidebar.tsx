import { LogOut, PanelLeftClose, PanelLeftOpen, BriefcaseBusiness, X } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { useAuth } from '../../context/AuthContext';
import { AUTH_TRANSLATIONS } from '../../i18n/authTranslations';
import { NAV_GROUP_ORDER, NAV_ITEMS } from '../../types/navigation';
import type { ModuleId, NavGroupId } from '../../types/navigation';
import { MODULE_THEMES } from '../../utils/moduleTheme';
import { Avatar } from '../ui/Avatar';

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
  const { displayName, user, signOut } = useAuth();
  const authT = AUTH_TRANSLATIONS[language];

  const collapsed = !mobile && sidebarCollapsed;

  const handleSelect = (id: ModuleId) => {
    setActiveModule(id);
    if (onNavigate) onNavigate();
  };

  return (
    <aside
      aria-label="Primary navigation"
      className={`flex flex-col h-full bg-white dark:bg-[#131C2E] border-r border-[#DDE4F0] dark:border-[#273651] transition-[width] duration-200 ease-out ${
        mobile ? 'w-[284px]' : collapsed ? 'w-[76px]' : 'w-[264px]'
      }`}
    >
      {/* Brand header */}
      <div
        className={`h-16 flex items-center shrink-0 border-b border-[#DDE4F0] dark:border-[#273651] ${
          collapsed ? 'justify-center px-2' : 'justify-between px-4'
        }`}
      >
        <button
          type="button"
          onClick={() => handleSelect('dashboard')}
          className="flex items-center gap-2.5 min-w-0 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB]/40 rounded-xl py-1 cursor-pointer"
          aria-label={t.appName}
        >
          <span className="h-9 w-9 rounded-xl bg-gradient-to-br from-[#2563EB] to-[#4F46E5] text-white shadow-sm shadow-blue-600/25 flex items-center justify-center shrink-0">
            <BriefcaseBusiness className="h-[18px] w-[18px]" strokeWidth={2.1} />
          </span>
          {!collapsed && (
            <span className="text-[16px] font-bold tracking-tight text-[#0F172A] dark:text-[#F1F5F9] whitespace-nowrap truncate">
              {t.appName}
            </span>
          )}
        </button>

        {mobile && onNavigate && (
          <button
            type="button"
            onClick={onNavigate}
            aria-label={t.common.close}
            className="h-9 w-9 rounded-xl flex items-center justify-center text-[#334155] dark:text-[#CBD5E1] hover:bg-[#EDF1F8] dark:hover:bg-[#1A253B] cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        )}
      </div>

      {/* Navigation groups with distinct coordinated icon identities */}
      <nav className="flex-1 overflow-y-auto py-3 px-2.5 space-y-5">
        {NAV_GROUP_ORDER.map((groupId: NavGroupId) => {
          const items = NAV_ITEMS.filter((item) => item.group === groupId);
          return (
            <div key={groupId} className="space-y-1">
              {!collapsed ? (
                <div className="px-2.5 pb-1.5 text-xs font-semibold text-[#475569] dark:text-[#94A3B8] whitespace-nowrap leading-[1.5]">
                  {t.navGroups[groupId]}
                </div>
              ) : (
                <div className="mx-3 my-2 h-px bg-[#DDE4F0] dark:bg-[#273651] first:hidden" />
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
                    className={`w-full flex items-center gap-3 rounded-xl min-h-[44px] py-1 transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB]/40 cursor-pointer group ${
                      collapsed ? 'justify-center px-0' : 'px-2.5'
                    } ${
                      active
                        ? `${modTheme.activeBg} ${modTheme.activeText} font-semibold shadow-xs`
                        : 'text-[#334155] dark:text-[#CBD5E1] hover:bg-[#EFF4FC] dark:hover:bg-[#1B2740] hover:text-[#0F172A] dark:hover:text-[#F8FAFC]'
                    }`}
                  >
                    <span
                      className={`h-8 w-8 rounded-lg flex items-center justify-center shrink-0 transition-transform duration-150 group-hover:scale-105 ${
                        active
                          ? `bg-gradient-to-br ${modTheme.iconGradient} text-white shadow-xs`
                          : modTheme.iconBg
                      }`}
                    >
                      <Icon className="h-[17px] w-[17px]" strokeWidth={2} />
                    </span>
                    {!collapsed && (
                      <span className="text-[14.5px] leading-[1.5] py-0.5 whitespace-nowrap truncate">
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
      <div className="border-t border-[#DDE4F0] dark:border-[#273651] p-2.5 space-y-1.5 shrink-0">
        <button
          type="button"
          onClick={() => handleSelect('profile')}
          title={collapsed ? displayName : undefined}
          className={`w-full flex items-center gap-2.5 rounded-xl p-1.5 hover:bg-[#EFF4FC] dark:hover:bg-[#1B2740] transition-colors duration-150 text-left cursor-pointer ${
            collapsed ? 'justify-center' : ''
          }`}
        >
          <Avatar name={displayName} size="sm" />
          {!collapsed && (
            <div className="min-w-0 flex-1">
              <div className="text-[13.5px] font-semibold text-[#0F172A] dark:text-[#F8FAFC] leading-[1.45] truncate">
                {displayName}
              </div>
              <div className="text-xs text-[#475569] dark:text-[#94A3B8] leading-[1.45] truncate">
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
            className={`w-full flex items-center gap-2.5 h-10 rounded-xl text-[13px] font-medium text-[#334155] dark:text-[#CBD5E1] hover:bg-[#EFF4FC] dark:hover:bg-[#1B2740] hover:text-[#0F172A] dark:hover:text-[#F8FAFC] transition-colors duration-150 cursor-pointer ${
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
