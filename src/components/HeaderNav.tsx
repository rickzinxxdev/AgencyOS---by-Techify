import React, { useState } from 'react';
import { Bell, Menu, X, Sparkles, Clock, ShieldCheck, Zap, MessageSquare } from 'lucide-react';
import { ChatNotificationItem, SystemUpdate, ViewType } from '../types';
import { FirestoreUserProfile } from '../lib/firebase';
import { TrialCountdownWidget } from './TrialCountdownWidget';
import { ALL_SYSTEM_MODULES, isUserMasterAdmin } from '../lib/permissions';

interface HeaderNavProps {
  title?: string;
  subtitle?: string;
  agencyName?: string;
  trialDaysRemaining?: number;
  activeView?: string;
  updates?: SystemUpdate[];
  // Mensagens de chat não lidas, de outras pessoas (o sininho abre o chat
  // direto na conversa da mensagem).
  chatNotifications?: ChatNotificationItem[];
  onOpenChatNotification?: (notification: ChatNotificationItem) => void;
  userProfile?: FirestoreUserProfile | null;
  onOpenDocs: () => void;
  onOpenUpgradeModal?: () => void;
  onOpenAuthModal?: () => void;
  onOpenPunchModal?: () => void;
  onToggleSidebar?: () => void;
  onNavigate?: (view: ViewType) => void;
}

const defaultUpdates: SystemUpdate[] = [];

export const HeaderNav: React.FC<HeaderNavProps> = ({
  title,
  subtitle,
  agencyName,
  activeView,
  updates,
  chatNotifications = [],
  onOpenChatNotification,
  userProfile,
  onOpenDocs: _onOpenDocs,
  onOpenUpgradeModal = () => {},
  onOpenAuthModal: _onOpenAuthModal = () => {},
  onOpenPunchModal,
  onToggleSidebar,
  onNavigate,
}) => {
  const [showNotifications, setShowNotifications] = useState(false);
  const updatesList = updates || defaultUpdates;

  const isMaster = isUserMasterAdmin(userProfile, userProfile?.email);

  // Resolve current module title and subtitle dynamically
  const currentModule = ALL_SYSTEM_MODULES.find((m) => m.id === activeView);
  const displayTitle = title || currentModule?.name || 'Dashboard Geral';
  const displaySubtitle = subtitle || currentModule?.description || 'Visão 360° da sua agência';

  return (
    <header className="h-16 border-b border-neutral-800 bg-[#0a0a0a] px-4 sm:px-6 flex items-center justify-between z-30 shrink-0 font-sans backdrop-blur-md">
      <div className="flex items-center gap-3 min-w-0">
        {onToggleSidebar && (
          <button
            onClick={onToggleSidebar}
            className="md:hidden inline-flex h-11 w-11 items-center justify-center rounded-xl text-neutral-400 hover:text-white hover:bg-neutral-900 border border-transparent hover:border-neutral-700 transition-all cursor-pointer shrink-0"
            aria-label="Abrir Menu Lateral"
          >
            <Menu className="w-5 h-5" />
          </button>
        )}
        <div className="min-w-0 truncate">
          <div className="flex items-center gap-2">
            <h1 className="text-sm sm:text-base font-bold text-white tracking-tight leading-tight truncate">
              {displayTitle}
            </h1>
            {agencyName && (
              <span className="hidden xl:inline-flex px-2 py-0.5 rounded-md text-[10px] font-bold bg-neutral-900 text-neutral-300 border border-neutral-700">
                🏢 {agencyName}
              </span>
            )}
          </div>
          <p className="text-[11px] sm:text-xs text-neutral-400 font-normal leading-tight mt-0.5 truncate hidden sm:block">
            {displaySubtitle}
          </p>
        </div>
      </div>

      <div className="flex items-center gap-2.5 sm:gap-3 shrink-0">
        {/* LeadsPay Master Shortcut */}
        {isMaster && onNavigate && (
          <button
            type="button"
            onClick={() => onNavigate('leadspay-master')}
            className={`min-h-11 px-3 py-1.5 rounded-xl font-black text-xs transition-all flex items-center gap-1.5 cursor-pointer shadow-md ${
              activeView === 'leadspay-master' || activeView === 'leadspay-companies'
                ? 'bg-[#142C60] text-white shadow-blue-900/40 font-extrabold'
                : 'bg-[#0D1834] hover:bg-[#142C60] text-blue-300 border border-[#243560]'
            }`}
            title="Acessar LeadsPay Master (Dashboard & Gestão de Empresas)"
          >
            <Zap className={`w-3.5 h-3.5 ${activeView === 'leadspay-master' || activeView === 'leadspay-companies' ? 'fill-white text-white' : 'fill-blue-300 text-blue-300'}`} />
            <span className="hidden sm:inline">LeadsPay</span>
          </button>
        )}

        {/* Quick Time Clock Action Button */}
        {onOpenPunchModal && (
          <button
            type="button"
            onClick={onOpenPunchModal}
            className="inline-flex min-h-11 items-center px-3 py-1.5 rounded-xl bg-white hover:bg-neutral-200 text-black font-extrabold text-xs transition-all shadow-md flex items-center gap-1.5 cursor-pointer"
            title="Bater Ponto Seguro com Biometria e GPS"
          >
            <Clock className="w-3.5 h-3.5 text-black shrink-0" />
            <span className="hidden sm:inline">Bater Ponto</span>
          </button>
        )}

        {/* Real-time 14-Day Trial Timer */}
        {userProfile && (
          <div className="hidden lg:block">
            <TrialCountdownWidget
              userProfile={userProfile}
              onOpenUpgradeModal={onOpenUpgradeModal}
            />
          </div>
        )}

        {/* Notifications Bell — mensagens do chat + atualizações da plataforma */}
        <div className="relative">
          <button
            onClick={() => setShowNotifications(!showNotifications)}
            className="inline-flex h-11 w-11 items-center justify-center rounded-xl bg-neutral-900 hover:bg-neutral-800 border border-neutral-700 text-neutral-300 hover:text-white transition-colors relative cursor-pointer"
            title="Notificações"
            aria-label={`Notificações${chatNotifications.length > 0 ? `, ${chatNotifications.length} mensagem(ns) não lida(s) no chat` : ''}`}
          >
            <Bell className="w-4 h-4" />
            {chatNotifications.length > 0 ? (
              <span className="absolute -top-1 -right-1 min-w-4 h-4 px-1 rounded-full bg-blue-500 text-white text-[10px] font-black flex items-center justify-center">
                {chatNotifications.length > 9 ? '9+' : chatNotifications.length}
              </span>
            ) : (
              updatesList.length > 0 && <span className="absolute top-1.5 right-1.5 w-2 h-2 rounded-full bg-white" />
            )}
          </button>

          {/* Notifications Dropdown Popup */}
          {showNotifications && (
            <div className="absolute right-0 mt-2 w-[min(20rem,calc(100vw-2rem))] sm:w-88 bg-neutral-950 border border-neutral-800 rounded-2xl shadow-2xl p-4 z-50 text-xs text-neutral-300 animate-in fade-in slide-in-from-top-2">
              <div className="flex items-center justify-between border-b border-neutral-800 pb-2 mb-3">
                <span className="font-bold text-white text-xs flex items-center gap-1.5">
                  <Bell className="w-4 h-4 text-white" /> Notificações
                </span>
                <button
                  onClick={() => setShowNotifications(false)}
                  aria-label="Fechar notificações"
                  className="inline-flex h-11 w-11 items-center justify-center rounded-lg text-neutral-400 hover:text-white cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>

              <div className="space-y-2.5 max-h-72 overflow-y-auto pr-1 custom-scrollbar">
                {chatNotifications.length > 0 && (
                  <div className="space-y-2">
                    <p className="px-1 text-[10px] font-black text-neutral-500 uppercase tracking-wider flex items-center gap-1.5">
                      <MessageSquare className="w-3.5 h-3.5" /> Mensagens do chat
                    </p>
                    {chatNotifications.map((item) => (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => {
                          setShowNotifications(false);
                          onOpenChatNotification?.(item);
                        }}
                        className="w-full p-3 rounded-xl bg-neutral-900 border border-[#243560] hover:border-blue-500/60 text-left space-y-1 cursor-pointer transition-colors"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-bold text-white text-xs leading-snug truncate">{item.senderName}</span>
                          <span className="text-[10px] text-neutral-500 font-mono shrink-0">
                            {item.createdAt ? item.createdAt.slice(11, 16) : ''}
                          </span>
                        </div>
                        <p className="text-[11px] text-neutral-400 leading-relaxed line-clamp-2">
                          {item.text}
                        </p>
                        <span className="text-[10px] font-bold text-blue-300">Abrir conversa →</span>
                      </button>
                    ))}
                  </div>
                )}

                <p className="px-1 pt-1 text-[10px] font-black text-neutral-500 uppercase tracking-wider flex items-center gap-1.5">
                  <Sparkles className="w-3.5 h-3.5" /> Atualizações da Plataforma
                </p>
                {updatesList.length === 0 && chatNotifications.length === 0 && (
                  <p className="p-3 text-neutral-400">Nenhuma atualização registrada.</p>
                )}
                {updatesList.map((item) => (
                  <div
                    key={item.id}
                    className="p-3 rounded-xl bg-neutral-900 border border-neutral-800 space-y-1"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-bold text-white text-xs leading-snug">{item.title}</span>
                      <span className="text-[10px] font-bold text-white bg-neutral-800 px-1.5 py-0.5 rounded-md border border-neutral-700 shrink-0">
                        {item.version}
                      </span>
                    </div>
                    <p className="text-[11px] text-neutral-400 leading-relaxed">
                      {item.description}
                    </p>
                    <div className="text-[10px] text-neutral-500 font-mono pt-1">{item.date}</div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Live status badge */}
        <div className="hidden sm:flex items-center gap-2 px-2.5 py-1 rounded-xl bg-neutral-900 border border-neutral-800 text-neutral-200">
          <span className="w-2 h-2 rounded-full bg-blue-400 shrink-0" />
          <span className="text-[11px] font-bold">Área da agência</span>
        </div>
      </div>
    </header>
  );
};
