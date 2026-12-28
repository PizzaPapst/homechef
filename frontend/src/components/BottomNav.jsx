import { NavLink } from 'react-router-dom';
import { BookOpen, PlusCircle, ShoppingCart } from 'lucide-react';

const NAV_ITEMS = [
  { to: '/', label: 'Sammlung', Icon: BookOpen, end: true },
  { to: '/import', label: 'Import', Icon: PlusCircle, end: false },
  { to: '/einkauf', label: 'Einkauf', Icon: ShoppingCart, end: false },
];

export default function BottomNav() {
  return (
    <nav
      aria-label="Hauptnavigation"
      className="fixed bottom-0 left-1/2 -translate-x-1/2 w-full max-w-[430px] bg-card border-t border-hairline z-30"
    >
      <div className="grid grid-cols-3 h-16">
        {NAV_ITEMS.map(({ to, label, Icon, end }) => (
          <NavLink
            key={to}
            to={to}
            end={end}
            className={({ isActive }) =>
              `relative flex flex-col items-center justify-center gap-1 h-16 text-xs font-medium transition-colors duration-150 ${
                isActive
                  ? 'text-accent'
                  : 'text-ink-muted hover:text-ink'
              }`
            }
          >
            {({ isActive }) => (
              <>
                <span
                  aria-hidden="true"
                  className={`absolute top-0 inset-x-8 h-[2px] rounded-b-full transition-opacity duration-150 ${
                    isActive ? 'bg-accent opacity-100' : 'opacity-0'
                  }`}
                />
                <Icon
                  className="w-[18px] h-[18px]"
                  strokeWidth={1.5}
                  aria-hidden="true"
                />
                <span>{label}</span>
              </>
            )}
          </NavLink>
        ))}
      </div>
    </nav>
  );
}
