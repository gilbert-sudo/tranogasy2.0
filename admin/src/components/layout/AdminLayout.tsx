import React, { useState } from 'react';
import type { AdminUser } from '@/lib/adminAuth';
import AdminSidebar, { type AdminPage } from './AdminSidebar';
import AdminTopbar from './AdminTopbar';

interface AdminLayoutProps {
  user: AdminUser;
  activePage: AdminPage;
  onSelectPage: (page: AdminPage) => void;
  pendingCount: number;
  pendingIosSubscriptionsCount: number;
  activeGroupsCount: number;
  totalGroupsCount: number;
  isLive: boolean;
  runActive: boolean;
  runPercent: number | null;
  statusHeadline: string | null;
  isRefreshing: boolean;
  onRefresh: () => void;
  onRunNow: () => void;
  onLogout: () => void;
  children: React.ReactNode;
}

export default function AdminLayout({
  user,
  activePage,
  onSelectPage,
  pendingCount,
  pendingIosSubscriptionsCount,
  activeGroupsCount,
  totalGroupsCount,
  isLive,
  runActive,
  runPercent,
  statusHeadline,
  isRefreshing,
  onRefresh,
  onRunNow,
  onLogout,
  children,
}: AdminLayoutProps) {
  const [isSidebarOpen, setIsSidebarOpen] = useState(false);
  const [isCollapsed, setIsCollapsed] = useState(() => {
    try {
      return localStorage.getItem('tranogasy_admin_sidebar_collapsed') === 'true';
    } catch {
      return false;
    }
  });

  const toggleCollapse = () => {
    setIsCollapsed((prev) => {
      const next = !prev;
      try {
        localStorage.setItem('tranogasy_admin_sidebar_collapsed', String(next));
      } catch {
        // ignore storage errors
      }
      return next;
    });
  };

  return (
    <div className="flex min-h-screen bg-transparent relative text-slate-900 dark:text-slate-100 transition-colors duration-300">
      {/* Mobile Sidebar Overlay */}
      {isSidebarOpen && (
        <div
          className="fixed inset-0 bg-slate-900/50 z-40 lg:hidden backdrop-blur-sm transition-opacity"
          onClick={() => setIsSidebarOpen(false)}
        />
      )}

      <AdminSidebar
        activePage={activePage}
        onSelectPage={onSelectPage}
        isOpen={isSidebarOpen}
        setIsOpen={setIsSidebarOpen}
        isCollapsed={isCollapsed}
        onToggleCollapse={toggleCollapse}
        pendingCount={pendingCount}
        pendingIosSubscriptionsCount={pendingIosSubscriptionsCount}
        activeGroupsCount={activeGroupsCount}
        totalGroupsCount={totalGroupsCount}
        isLive={isLive}
        runActive={runActive}
        runPercent={runPercent}
        onRunNow={onRunNow}
        onLogout={onLogout}
      />

      {/* Main Content Area */}
      <div
        className={`flex-1 flex flex-col min-w-0 transition-all duration-300 ${
          isCollapsed ? 'lg:pl-20' : 'lg:pl-64 2xl:pl-72'
        }`}
      >
        <AdminTopbar
          user={user}
          activePage={activePage}
          onMenuClick={() => setIsSidebarOpen(true)}
          onSelectPage={onSelectPage}
          onRefresh={onRefresh}
          isRefreshing={isRefreshing}
          isLive={isLive}
          runActive={runActive}
          runPercent={runPercent}
          statusHeadline={statusHeadline}
          onLogout={onLogout}
        />

        <main className="flex-1 p-4 sm:p-5 lg:p-6 2xl:px-10 max-w-[1600px] w-full mx-auto pb-20">
          {children}
        </main>
      </div>
    </div>
  );
}
