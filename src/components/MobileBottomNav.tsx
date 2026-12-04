import React from 'react';
import {
  LayoutDashboard,
  PieChart,
  Wallet,
  Calculator,
  Menu,
} from 'lucide-react';
import type { TabId } from '../types/finance';

interface MobileBottomNavProps {
  activeTab: TabId;
  onSelectTab: (tab: TabId) => void;
  onOpenDrawer: () => void;
}

export const MobileBottomNav: React.FC<MobileBottomNavProps> = ({
  activeTab,
  onSelectTab,
  onOpenDrawer,
}) => {
  const items: Array<{
    id: TabId;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
  }> = [
    { id: 'dashboard', label: 'Inicio', icon: LayoutDashboard },
    { id: 'presupuestos', label: 'Presup.', icon: PieChart },
    { id: 'activos', label: 'Activos', icon: Wallet },
    { id: 'economia', label: 'Economía', icon: Calculator },
  ];

  return (
    <nav
      aria-label="Navegación móvil"
      className="md:hidden fixed bottom-0 inset-x-0 z-30 bg-[#17201c]/95 backdrop-blur-md border-t border-[#2e453a]/60 pb-[env(safe-area-inset-bottom)]"
    >
      <div className="grid grid-cols-5 h-14">
        {items.map((item) => {
          const Icon = item.icon;
          const isActive = activeTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onSelectTab(item.id)}
              aria-current={isActive ? 'page' : undefined}
              className={`flex flex-col items-center justify-center gap-0.5 transition-colors ${
                isActive ? 'text-[#bfdd31]' : 'text-[#98aba2]'
              }`}
            >
              <Icon className="w-5 h-5" />
              <span className="text-[10px] font-semibold leading-none">{item.label}</span>
            </button>
          );
        })}
        <button
          type="button"
          onClick={onOpenDrawer}
          aria-label="Abrir todos los módulos"
          className="flex flex-col items-center justify-center gap-0.5 text-[#98aba2] active:text-white transition-colors"
        >
          <Menu className="w-5 h-5" />
          <span className="text-[10px] font-semibold leading-none">Más</span>
        </button>
      </div>
    </nav>
  );
};
