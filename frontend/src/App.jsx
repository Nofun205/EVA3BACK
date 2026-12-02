import React, { useState } from 'react'
import {
  LayoutDashboard,
  Wrench,
  Building2,
  ClipboardList,
  Settings,
  LogOut,
  ShieldCheck,
} from 'lucide-react'
import { getStoredSession, logoutJWT } from './api'
import LoginView from './components/LoginView'
import DashboardView from './components/DashboardView'
import HerramientasView from './components/HerramientasView'
import ContratistasView from './components/ContratistasView'
import AlquileresView from './components/AlquileresView'
import MantenimientosView from './components/MantenimientosView'

const TABS = [
  { id: 'dashboard', label: 'Dashboard AWS', icon: LayoutDashboard },
  { id: 'herramientas', label: 'Herramientas', icon: Wrench },
  { id: 'contratistas', label: 'Contratistas', icon: Building2 },
  { id: 'alquileres', label: 'Alquileres & Mora', icon: ClipboardList },
  { id: 'mantenimientos', label: 'Mantenimientos', icon: Settings },
]

export default function App() {
  const initialSession = getStoredSession()
  const [user, setUser] = useState(initialSession.access ? initialSession.user : null)
  const [activeTab, setActiveTab] = useState('dashboard')

  const handleLogout = async () => {
    await logoutJWT()
    setUser(null)
  }

  if (!user) {
    return <LoginView onLoginSuccess={(u) => setUser(u)} />
  }

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 flex flex-col">
      <header className="border-b border-slate-800 bg-slate-900/80 backdrop-blur sticky top-0 z-40">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-amber-500/15 border border-amber-500/30 flex items-center justify-center text-amber-400">
              <ShieldCheck className="w-5 h-5" />
            </div>
            <div>
              <span className="font-extrabold tracking-tight text-white">BUILDCORP</span>
              <span className="hidden sm:inline-block ml-2 text-[11px] font-semibold px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-300 border border-emerald-500/30">
                SPA React · JWT
              </span>
            </div>
          </div>

          <nav className="flex items-center gap-1 overflow-x-auto">
            {TABS.map((t) => {
              const Icon = t.icon
              const active = activeTab === t.id
              return (
                <button
                  key={t.id}
                  onClick={() => setActiveTab(t.id)}
                  className={`inline-flex items-center gap-2 px-3 py-2 rounded-xl text-xs sm:text-sm font-semibold transition whitespace-nowrap ${
                    active
                      ? 'bg-amber-500 text-slate-950'
                      : 'text-slate-300 hover:bg-slate-800 hover:text-white'
                  }`}
                >
                  <Icon className="w-4 h-4" />
                  {t.label}
                </button>
              )
            })}
          </nav>

          <div className="flex items-center gap-3">
            <div className="hidden md:block text-right">
              <div className="text-xs font-bold text-white">{user.username}</div>
              <div className="text-[11px] text-amber-400 font-semibold">{user.role}</div>
            </div>
            <button
              onClick={handleLogout}
              title="Cerrar sesión y revocar JWT"
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-slate-800 hover:bg-rose-500/20 hover:text-rose-300 text-xs font-semibold transition"
            >
              <LogOut className="w-4 h-4" />
              <span className="hidden sm:inline">Salir</span>
            </button>
          </div>
        </div>
      </header>

      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 py-8">
        {activeTab === 'dashboard' && <DashboardView />}
        {activeTab === 'herramientas' && <HerramientasView user={user} />}
        {activeTab === 'contratistas' && <ContratistasView />}
        {activeTab === 'alquileres' && <AlquileresView />}
        {activeTab === 'mantenimientos' && <MantenimientosView />}
      </main>
    </div>
  )
}
