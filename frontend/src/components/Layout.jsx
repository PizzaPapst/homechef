import BottomNav from './BottomNav.jsx';

export default function Layout({ children, showBottomNav = true }) {
  return (
    <div className="max-w-[430px] mx-auto min-h-screen bg-paper text-ink relative flex flex-col sm:border-x border-hairline">
      <main className={`flex-1 animate-page-in ${showBottomNav ? 'pb-24' : 'pb-8'}`}>
        {children}
      </main>
      {showBottomNav && <BottomNav />}
    </div>
  );
}
