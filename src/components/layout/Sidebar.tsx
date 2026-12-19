import React, { useState } from 'react';
import {
  LayoutDashboard,
  Truck,
  Route,
  Users,
  Building2,
  MessageSquare,
  Receipt,
  Fuel,
  Wrench,
  BarChart3,
  Settings,
  Sun,
  Moon,
  ChevronDown,
  X,
  Circle,
  FileText,
  Satellite,
  DollarSign,
  ShoppingCart,
  Package,
  MapPin,
  Target,
  Camera,
  AlertTriangle,
  Bell,
  Shield,
  Globe,
  HardHat,
} from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { useStore } from '../../store/useStore';
import { usePermission } from '../../hooks/usePermission';
import { useBranch } from '../../contexts/BranchContext';
import { MODULE_PERMISSIONS } from '../../lib/modulePermissions';
import { getPathForModule } from '../../router/routes';
import type { ModuleName } from '../../types';

interface NavItem {
  id: ModuleName;
  label: string;
  icon: React.ComponentType<{ size?: number; className?: string }>;
}

interface NavSection {
  id: string;
  label: string;
  icon: React.ComponentType<{ size?: number; className?: string }>;
  items: NavItem[];
}

// Core-first navigation (Phase 1): the modules a fleet owner opens daily
// stay visible by default. Every other module remains available under
// "More modules" — no routes, permissions, or module code are removed.
const navSections: NavSection[] = [
  {
    id: 'core',
    label: 'Core',
    icon: LayoutDashboard,
    items: [
      { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
      { id: 'trips', label: 'Trips', icon: Route },
      { id: 'market', label: 'Market Hire', icon: ShoppingCart },
      { id: 'earthmover', label: 'Sites / Log Sheet', icon: HardHat },
      { id: 'fleet', label: 'Fleet', icon: Truck },
      { id: 'drivers', label: 'Drivers', icon: Users },
      { id: 'customers', label: 'Customers', icon: Building2 },
      { id: 'vendors', label: 'Vendors', icon: Users },
      { id: 'billing', label: 'Billing', icon: Receipt },
      { id: 'accounts', label: 'Cash & Bank', icon: DollarSign },
      { id: 'documents', label: 'Documents', icon: FileText },
      { id: 'expiry', label: 'Doc Expiry', icon: AlertTriangle },
      { id: 'notifications', label: 'Notifications', icon: Bell },
    ],
  },
  {
    id: 'more_operations',
    label: 'More modules · Operations',
    icon: Route,
    items: [
      { id: 'enquiries', label: 'Enquiries', icon: MessageSquare },
      { id: 'indents', label: 'Indents / Orders', icon: Package },
      { id: 'contracts', label: 'Contracts', icon: FileText },
      { id: 'routes', label: 'Route Master', icon: MapPin },
      { id: 'transfers', label: 'Branch Transfers', icon: Package },
    ],
  },
  {
    id: 'more_finance',
    label: 'More modules · Finance',
    icon: Receipt,
    items: [
      { id: 'purchases', label: 'Purchases', icon: ShoppingCart },
      { id: 'sales', label: 'Sales', icon: Receipt },
      { id: 'pnl', label: 'P&L / Balance Sheet', icon: DollarSign },
      { id: 'gstreports', label: 'GST Reports', icon: FileText },
      { id: 'profitability', label: 'Profitability', icon: DollarSign },
      { id: 'creditblock', label: 'Credit Control', icon: DollarSign },
      { id: 'payroll', label: 'Payroll', icon: DollarSign },
      { id: 'attendance', label: 'Attendance & Leave', icon: DollarSign },
      { id: 'inventory', label: 'Inventory', icon: Package },
    ],
  },
  {
    id: 'more_fleet_ops',
    label: 'More modules · Fleet Ops',
    icon: Wrench,
    items: [
      { id: 'fuel', label: 'Fuel', icon: Fuel },
      { id: 'tyres', label: 'Tyres', icon: Circle },
      { id: 'maintenance', label: 'Maintenance', icon: Wrench },
      { id: 'workorders', label: 'Work Orders', icon: Wrench },
      { id: 'challans', label: 'Challans', icon: FileText },
      { id: 'ewaybill', label: 'E-Way Bill', icon: FileText },
      { id: 'claims', label: 'Claims & Insurance', icon: AlertTriangle },
    ],
  },
  {
    id: 'more_tracking',
    label: 'More modules · Tracking & AI',
    icon: Satellite,
    items: [
      { id: 'gps', label: 'GPS Settings', icon: Satellite },
      { id: 'geofencing', label: 'Geofencing', icon: MapPin },
      { id: 'sla', label: 'SLA Monitor', icon: Target },
      { id: 'dashcam', label: 'AI Dashcam', icon: Camera },
      { id: 'fueltheft', label: 'Fuel Alerts', icon: AlertTriangle },
      { id: 'predictive', label: 'AI Analytics', icon: Target },
      { id: 'trackinglinks', label: 'Tracking Links', icon: Globe },
    ],
  },
  {
    id: 'more_admin',
    label: 'More modules · Admin',
    icon: Shield,
    items: [
      { id: 'reports', label: 'Reports', icon: BarChart3 },
      { id: 'approvals', label: 'Approvals', icon: Shield },
      { id: 'audittrail', label: 'Audit Trail', icon: Shield },
      { id: 'portal', label: 'Customer Portal', icon: Globe },
      { id: 'vendorportal', label: 'Vendor Portal', icon: Globe },
      { id: 'restapi', label: 'REST API', icon: Globe },
      { id: 'mobileapp', label: 'Mobile App', icon: Bell },
      { id: 'settings', label: '⚙ Settings & Users', icon: Settings },
    ],
  },
];

export default function Sidebar() {
  const {
    activeModule,
    sidebarCollapsed,
    theme,
    user,
    setActiveModule,
    toggleSidebar,
    toggleTheme,
  } = useStore();

  const navigate = useNavigate();

  // Branch state from Supabase-backed BranchContext (not Zustand)
  const { accessibleBranches, selectedBranchId, hasAllBranchAccess, selectBranch } = useBranch();

  const [branchOpen, setBranchOpen] = useState(false);
  const [expandedSections, setExpandedSections] = useState<string[]>(['core']);

  const { can } = usePermission();

  // Permission-based module access using the central MODULE_PERMISSIONS registry.
  // If a module is not in the registry, access is DENIED (deny-by-default).
  const canAccessModule = (moduleId: ModuleName): boolean => {
    const perms = MODULE_PERMISSIONS[moduleId];
    if (!perms) return false; // Unknown module = denied
    return can(perms.view);
  };

  const toggleSection = (sectionId: string) => {
    setExpandedSections(prev =>
      prev.includes(sectionId) ? prev.filter(s => s !== sectionId) : [...prev, sectionId]
    );
  };

  const handleNavClick = (module: ModuleName) => {
    setActiveModule(module);
    navigate(getPathForModule(module));
    if (window.innerWidth < 1024) {
      toggleSidebar();
    }
  };

  return (
    <>
      {/* Mobile backdrop */}
      {!sidebarCollapsed && (
        <div
          className="fixed inset-0 bg-black/50 z-40 lg:hidden"
          onClick={toggleSidebar}
        />
      )}

      {/* Sidebar */}
      <aside
        className={`fixed top-0 left-0 h-full z-50 flex flex-col transition-all duration-300 ease-in-out
          ${sidebarCollapsed ? 'w-[68px]' : 'w-[260px]'}
          ${sidebarCollapsed ? '-translate-x-full lg:translate-x-0' : 'translate-x-0'}
        `}
        style={{
          backgroundColor: 'var(--bg-primary)',
          borderRight: '1px solid var(--border-color)',
        }}
      >
        {/* Logo Section */}
        <div className="flex items-center justify-between px-4 h-16 flex-shrink-0">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-indigo-500 via-purple-500 to-pink-500 flex items-center justify-center flex-shrink-0 shadow-lg shadow-indigo-500/20">
              <Truck size={18} className="text-white" />
            </div>
            {!sidebarCollapsed && (
              <div className="animate-fade-in">
                <h1 className="text-sm font-bold" style={{ color: 'var(--text-primary)' }}>
                  Garud AI
                </h1>
                <p className="text-[10px] font-medium" style={{ color: 'var(--text-tertiary)' }}>
                  Transport ERP
                </p>
              </div>
            )}
          </div>
          {!sidebarCollapsed && (
            <button
              onClick={toggleSidebar}
              className="lg:hidden p-1 rounded-lg hover:bg-[var(--bg-tertiary)] transition-colors"
            >
              <X size={18} style={{ color: 'var(--text-secondary)' }} />
            </button>
          )}
        </div>

        {/* Separator */}
        <div className="mx-3 h-px" style={{ backgroundColor: 'var(--border-color)' }} />

        {/* Branch Selector */}
        {!sidebarCollapsed && (
          <div className="px-3 py-3 relative">
            <button
              onClick={() => setBranchOpen(!branchOpen)}
              className="w-full flex items-center justify-between px-3 py-2 rounded-lg text-xs font-medium transition-colors hover:bg-[var(--bg-tertiary)]"
              style={{ color: 'var(--text-secondary)' }}
            >
              <span className="truncate">{selectedBranchId === null ? 'All Branches' : accessibleBranches.find(b => b.id === selectedBranchId)?.name || 'Select Branch'}</span>
              <ChevronDown
                size={14}
                className={`transition-transform ${branchOpen ? 'rotate-180' : ''}`}
              />
            </button>
            {branchOpen && (
              <div
                className="absolute left-3 right-3 mt-1 rounded-lg shadow-lg border z-10 animate-slide-in"
                style={{
                  backgroundColor: 'var(--bg-primary)',
                  borderColor: 'var(--border-color)',
                }}
              >
                {hasAllBranchAccess && (
                <button
                  key="all"
                  onClick={() => {
                    selectBranch(null);
                    setBranchOpen(false);
                  }}
                  className={`w-full text-left px-3 py-2 text-xs transition-colors first:rounded-t-lg
                    ${selectedBranchId === null ? 'font-semibold' : ''}
                  `}
                  style={{
                    color: selectedBranchId === null ? 'var(--accent)' : 'var(--text-secondary)',
                    backgroundColor: selectedBranchId === null ? 'var(--accent-light)' : 'transparent',
                  }}
                >
                  All Branches
                </button>
                )}
                {accessibleBranches.map((branch) => (
                  <button
                    key={branch.id}
                    onClick={() => {
                      selectBranch(branch.id);
                      setBranchOpen(false);
                    }}
                    className={`w-full text-left px-3 py-2 text-xs transition-colors first:rounded-t-lg last:rounded-b-lg
                      ${selectedBranchId === branch.id ? 'font-semibold' : ''}
                    `}
                    style={{
                      color: selectedBranchId === branch.id ? 'var(--accent)' : 'var(--text-secondary)',
                      backgroundColor: selectedBranchId === branch.id ? 'var(--accent-light)' : 'transparent',
                    }}
                  >
                    {branch.name} ({branch.code})
                  </button>
                ))}
              </div>
            )}
          </div>
        )}

        {/* Separator */}
        <div className="mx-3 h-px" style={{ backgroundColor: 'var(--border-color)' }} />

        {/* Navigation - Collapsible Sections */}
        <nav className="flex-1 overflow-y-auto py-3 px-2">
          {navSections.map((section) => {
            const SectionIcon = section.icon;
            const isExpanded = expandedSections.includes(section.id);
            const sectionItems = section.items.filter(item => canAccessModule(item.id));
            if (sectionItems.length === 0) return null;
            const hasActiveItem = sectionItems.some(item => item.id === activeModule);

            return (
              <div key={section.id} className="mb-1">
                <button
                  onClick={() => toggleSection(section.id)}
                  className="w-full flex items-center justify-between px-3 py-2 rounded-xl text-xs font-semibold uppercase tracking-wider transition-colors"
                  style={{ color: hasActiveItem ? 'var(--accent)' : 'var(--text-tertiary)' }}
                >
                  <div className="flex items-center gap-2">
                    <SectionIcon size={14} />
                    {!sidebarCollapsed && <span>{section.label}</span>}
                  </div>
                  {!sidebarCollapsed && (
                    <ChevronDown size={12} className={`transition-transform ${isExpanded ? 'rotate-180' : ''}`} />
                  )}
                </button>
                {isExpanded && !sidebarCollapsed && (
                  <div className="mt-0.5 space-y-0.5 pl-2">
                    {sectionItems.map(item => {
                      const Icon = item.icon;
                      const isActive = activeModule === item.id;
                      return (
                        <button
                          key={item.id}
                          onClick={() => handleNavClick(item.id)}
                          className={`w-full flex items-center gap-3 px-3 py-2 rounded-xl text-sm font-medium transition-all duration-200 group relative
                            ${isActive ? 'border-l-[3px]' : 'border-l-[3px] border-transparent'}
                          `}
                          style={{
                            backgroundColor: isActive ? 'var(--accent-light)' : 'transparent',
                            color: isActive ? 'var(--accent)' : 'var(--text-secondary)',
                            borderLeftColor: isActive ? 'var(--accent)' : 'transparent',
                          }}
                          title={sidebarCollapsed ? item.label : undefined}
                        >
                          <div className="transition-transform duration-200 group-hover:scale-110 flex-shrink-0">
                            <Icon size={18} />
                          </div>
                          <span className="truncate">{item.label}</span>
                          {/* Tooltip for collapsed mode */}
                          {sidebarCollapsed && (
                            <div
                              className="absolute left-full ml-3 px-2 py-1 rounded-md text-xs font-medium whitespace-nowrap opacity-0 group-hover:opacity-100 pointer-events-none transition-opacity z-50"
                              style={{
                                backgroundColor: 'var(--bg-tertiary)',
                                color: 'var(--text-primary)',
                              }}
                            >
                              {item.label}
                            </div>
                          )}
                        </button>
                      );
                    })}
                  </div>
                )}
                {/* Collapsed mode: show only section icon */}
                {sidebarCollapsed && (
                  <div className="space-y-0.5">
                    {sectionItems.map(item => {
                      const Icon = item.icon;
                      const isActive = activeModule === item.id;
                      return (
                        <button
                          key={item.id}
                          onClick={() => handleNavClick(item.id)}
                          className="w-full flex items-center justify-center py-2 rounded-xl transition-all duration-200 group relative"
                          style={{
                            backgroundColor: isActive ? 'var(--accent-light)' : 'transparent',
                            color: isActive ? 'var(--accent)' : 'var(--text-secondary)',
                          }}
                          title={item.label}
                        >
                          <Icon size={18} />
                          <div
                            className="absolute left-full ml-3 px-2 py-1 rounded-md text-xs font-medium whitespace-nowrap opacity-0 group-hover:opacity-100 pointer-events-none transition-opacity z-50"
                            style={{
                              backgroundColor: 'var(--bg-tertiary)',
                              color: 'var(--text-primary)',
                            }}
                          >
                            {item.label}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })}
        </nav>

        {/* Separator */}
        <div className="mx-3 h-px" style={{ backgroundColor: 'var(--border-color)' }} />

        {/* Bottom Section */}
        <div className="p-3 space-y-2 flex-shrink-0">
          {/* Dark Mode Toggle */}
          <button
            onClick={toggleTheme}
            className="w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium transition-all duration-200 group"
            style={{ color: 'var(--text-secondary)' }}
            title={sidebarCollapsed ? (theme === 'dark' ? 'Light Mode' : 'Dark Mode') : undefined}
          >
            <div className="transition-transform duration-200 group-hover:scale-110 flex-shrink-0">
              {theme === 'dark' ? <Sun size={20} /> : <Moon size={20} />}
            </div>
            {!sidebarCollapsed && (
              <span className="animate-fade-in">
                {theme === 'dark' ? 'Light Mode' : 'Dark Mode'}
              </span>
            )}
          </button>

          {/* User Card */}
          <div
            className="flex items-center gap-3 px-3 py-2.5 rounded-xl transition-colors"
            style={{ backgroundColor: 'var(--bg-tertiary)' }}
          >
            <div className="w-8 h-8 rounded-full bg-gradient-to-br from-indigo-500 via-purple-500 to-pink-500 flex items-center justify-center flex-shrink-0 shadow-md shadow-indigo-500/20">
              <span className="text-white text-xs font-bold">
                {user.name.charAt(0)}
              </span>
            </div>
            {!sidebarCollapsed && (
              <div className="overflow-hidden animate-fade-in">
                <p className="text-xs font-semibold truncate" style={{ color: 'var(--text-primary)' }}>
                  {user.name}
                </p>
                <p className="text-[10px] truncate" style={{ color: 'var(--text-tertiary)' }}>
                  {(can('settings.manage') ? 'Admin' : (can('trips.create') ? 'Operations' : 'Member')).replace('_', ' ').replace(/\b\w/g, (c) => c.toUpperCase())}
                </p>
              </div>
            )}
          </div>
        </div>
      </aside>
    </>
  );
}
