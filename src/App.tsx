import React, { useState, useEffect, useMemo, useRef } from 'react';
import {
  ViewType,
  AppState,
  TimeClockRecord,
  ProspectionDemand,
  ProspectionClosedContract,
  ChatMessage,
  ChatChannel,
  ChatNotificationItem,
  TechifyPackageOption,
} from './types';
import { loadState, saveState } from './lib/storage';
import { ensureNotificationAudioUnlocked, playNotificationSound } from './lib/notificationSound';
import { onAuthStateChanged, User } from 'firebase/auth';
import {
  auth,
  FirestoreUserProfile,
  subscribeToUserProfile,
  subscribeToUserCollection,
  subscribeAllUsers,
  subscribeAgencyChatMessages,
  subscribeAgencyChatChannels,
  sendAgencyChatMessage,
  deleteAgencyChatMessage,
  createAgencyChatChannel,
  markAgencyChatChannelAsRead,
  AGENCY_REGISTERED_TEAM_MEMBERS,
  getOrCreateUserProfile,
  addCollectionItem,
  deleteCollectionItem,
  updateCollectionItem,
  updateUserProfileInFirestore,
  batchDeleteCollectionItems,
  getStoredSession,
  logoutUser,
} from './lib/firebase';
import { usePresence } from './hooks/usePresence';

// Components
import { Sidebar } from './components/Sidebar';
import { HeaderNav } from './components/HeaderNav';
import { AIAssistantWidget } from './components/AIAssistantWidget';
import { TechnicalDocsModal } from './components/TechnicalDocsModal';
import { AuthModal } from './components/AuthModal';
import { TrialPaywallOverlay } from './components/TrialPaywallOverlay';
import { EmailVerificationGuard } from './components/EmailVerificationGuard';
import { LockedModuleView } from './components/LockedModuleView';
import { TrialCountdownBanner } from './components/TrialCountdownBanner';
import { hasModuleAccess, isUserMasterAdmin, ALL_OPERATIONAL_MODULE_IDS, ALL_MODULE_IDS, ALL_SYSTEM_MODULES } from './lib/permissions';
import { ArrowLeft } from 'lucide-react';

// Views
import { LandingView } from './views/LandingView';
import { TrialSignupView } from './views/TrialSignupView';
import { DashboardGeralView } from './views/DashboardGeralView';
import { EmpresasProcessoView } from './views/EmpresasProcessoView';
import { KPIsView } from './views/KPIsView';
import { FluxoCaixaView } from './views/FluxoCaixaView';
import { MapsScraperView } from './views/MapsScraperView';
import { ProspectionView } from './views/ProspectionView';
import { ProfileView } from './views/ProfileView';
import { SocialHubView } from './views/SocialHubView';
import { EstoqueView } from './views/EstoqueView';
import { KanbanView } from './views/KanbanView';
import { RelatoriosView } from './views/RelatoriosView';
import { CampanhasView } from './views/CampanhasView';
import { AgendaView } from './views/AgendaView';
import { CalculadoraROIView } from './views/CalculadoraROIView';
import { IAConsultoraView } from './views/IAConsultoraView';
import { AdminView } from './views/AdminView';
import { LeadsPayMasterView } from './views/LeadsPayMasterView';
import { DesignerHubView } from './views/DesignerHubView';
import { MarketingHubView } from './views/MarketingHubView';
import { PainelLiderancaView } from './views/PainelLiderancaView';
import { PontoView } from './views/PontoView';
import { EmpresaChatView } from './views/EmpresaChatView';
import { SecureTimeClockModal } from './components/timeclock/SecureTimeClockModal';
import { buildCorrectionRecord } from './lib/ponto';

// UID do dono da agência (Rick). Só ele vê o banner de erro do Firestore.
const AGENCY_OWNER_UID = 'D8wSusAPHhh6Ndy4wRxlYD0WXWU2';

// Teto de segurança por coleção (guarda-corpo, não paginação): com o volume
// real de hoje o teto nunca morde. Ver plano-minimo-requisicoes.md.
const DATA_COLLECTION_LIMIT = 500;

// Coleções do Firestore que cada tela realmente usa (levantado das props
// que cada view recebe no render). Só a tela aberta tem escuta ativa; os
// dados já carregados ficam em cache no state ao trocar de tela.
// Telas fora da tabela não usam nenhuma subcoleção de users/{uid}.
const VIEW_COLLECTIONS: Partial<Record<ViewType, string[]>> = {
  dashboard: ['kpiPeriods', 'transactions', 'campaigns', 'leads', 'stockItems', 'tasks', 'prospectionContracts'],
  kpis: ['kpiPeriods'],
  'fluxo-caixa': ['transactions'],
  'maps-scraper': ['leads'],
  profile: ['timeClockRecords'],
  prospection: ['prospectionDemands', 'prospectionContracts', 'techifyPackages'],
  estoque: ['stockItems'],
  kanban: ['tasks'],
  relatorios: ['kpiPeriods', 'transactions', 'campaigns', 'leads', 'stockItems'],
  campanhas: ['campaigns'],
  marketing: ['marketingCampaigns', 'marketingEditorials', 'marketingFunnels', 'marketingEmailFlows', 'marketingCopies'],
  agenda: ['events'],
  designer: ['designProjects', 'designFolders', 'designBriefings', 'designPackages', 'designComments'],
  lideranca: [
    'campaigns', 'leads', 'events', 'socialPosts', 'designProjects',
    'marketingCampaigns', 'marketingEditorials', 'marketingFunnels', 'marketingEmailFlows', 'marketingCopies',
    'timeClockRecords', 'leadershipGoals', 'leadershipNotices',
  ],
  ponto: ['timeClockRecords', 'employeeWorkSchedules', 'pontoCorrections'],
  chat: ['timeClockRecords', 'prospectionDemands', 'prospectionContracts', 'techifyPackages'],
};

// Telas com branch no main do App. Qualquer activeView fora desta lista
// (e fora de 'landing'/'trial-signup', tratadas antes) cai no fallback
// "Tela não encontrada" em vez de um main vazio.
const KNOWN_APP_VIEWS: string[] = [
  'dashboard',
  'empresas',
  'kpis',
  'fluxo-caixa',
  'maps-scraper',
  'profile',
  'prospection',
  'social-hub',
  'estoque',
  'kanban',
  'relatorios',
  'campanhas',
  'marketing',
  'agenda',
  'calculadora-roi',
  'ia-consultora',
  'designer',
  'lideranca',
  'ponto',
  'admin',
  'leadspay-master',
  'leadspay-companies',
  'chat',
];

export default function App() {
  const [state, setState] = useState<AppState>(() => loadState());
  const [sidebarOpen, setSidebarOpen] = useState(false);
  // Histórico de telas internas para o botão Voltar voltar de verdade
  // (tela anterior), não só para o dashboard.
  const [navHistory, setNavHistory] = useState<ViewType[]>([]);
  const activeViewRef = useRef<ViewType>(state.activeView);
  useEffect(() => {
    activeViewRef.current = state.activeView;
  }, [state.activeView]);
  const [showDocsModal, setShowDocsModal] = useState(false);

  // Firebase Auth & Realtime Firestore State
  const [user, setUser] = useState<User | null>(null);
  const [userProfile, setUserProfile] = useState<FirestoreUserProfile | null>(null);
  const [allUsers, setAllUsers] = useState<FirestoreUserProfile[]>(AGENCY_REGISTERED_TEAM_MEMBERS);
  const [showAuthModal, setShowAuthModal] = useState(false);
  const [authModalMode, setAuthModalMode] = useState<'login' | 'signup'>('login');
  const [showUpgradeModal, setShowUpgradeModal] = useState(false);
  const [showPunchModal, setShowPunchModal] = useState(false);
  const [firestorePermissionNotice, setFirestorePermissionNotice] = useState(false);
  const [copiedRules, setCopiedRules] = useState(false);
  // Workspace de dados resolvido no login (dono ou agencyOwnerUid do
  // funcionário). As escutas por-tela dependem dele (item 3).
  const [dataOwnerUid, setDataOwnerUid] = useState<string | null>(null);
  // Canal a focar no chat quando a abertura vem do sininho.
  const [pendingChatChannel, setPendingChatChannel] = useState<{
    channelId: string;
    directEmail?: string;
  } | null>(null);

  useEffect(() => {
    const handlePermissionDenied = () => {
      setFirestorePermissionNotice(true);
    };
    window.addEventListener('agencyos_firestore_permission_denied', handlePermissionDenied);
    return () => {
      window.removeEventListener('agencyos_firestore_permission_denied', handlePermissionDenied);
    };
  }, []);

  // Real-time Firebase Presence (Online/Offline status tracking)
  usePresence(user?.uid || userProfile?.uid, user?.email || userProfile?.email);

  // Sync with localStorage as fallback
  useEffect(() => {
    saveState(state);
  }, [state]);

  // Unified Auth Listener & Realtime Firestore Sync
  useEffect(() => {
    let unsubs: (() => void)[] = [];

    const clearSubscriptions = () => {
      unsubs.forEach((fn) => {
        try {
          fn();
        } catch (e) {
          console.warn('Error clearing sub:', e);
        }
      });
      unsubs = [];
    };

    const resolveActiveUser = async () => {
      clearSubscriptions();

      const currentAuthUser = auth.currentUser;

      const activeUid = currentAuthUser?.uid || null;
      const activeUserObj: User | null = currentAuthUser || null;

      setUser(activeUserObj);

      if (activeUid) {
        // Start cross-workspace realtime listeners only after Firebase Auth
        // has established a real user. They must be narrowed by tenant rules
        // before a secure multi-tenant production rollout.
      // Global all users subscription for chat and team recognition
      const unsubAllUsers = subscribeAllUsers((users) => {
        setAllUsers(users);
      });
      unsubs.push(unsubAllUsers);
  
      // Global Agency Chat Messages Subscription (Realtime, shared across entire team)
      const unsubGlobalChatMessages = subscribeAgencyChatMessages((chatMessages) => {
        setState((prev) => ({ ...prev, chatMessages }));
      });
      unsubs.push(unsubGlobalChatMessages);
  
      // Global Agency Chat Channels Subscription
      const unsubGlobalChatChannels = subscribeAgencyChatChannels((chatChannels) => {
        setState((prev) => ({ ...prev, chatChannels }));
      });
      unsubs.push(unsubGlobalChatChannels);
  
  
        let lastSubscribedDataUid = '';

        // Realtime subscription to User Profile with loop guard
        const unsubProfile = subscribeToUserProfile(activeUid, async (storedProfile) => {
          if (storedProfile) {
            // Never mutate a company relationship by searching other users'
            // emails. A staff member must have an explicit agencyOwnerUid
            // provisioned by the company's trusted invitation flow.
            if (isUserMasterAdmin(storedProfile, storedProfile.email)) {
              storedProfile.allowedModules = ALL_MODULE_IDS; // UI only; backend checks claims
            }
            setUserProfile(storedProfile);
            const verifiedLink = storedProfile.agencyOwnerUid;
            const targetWorkspace =
              verifiedLink && verifiedLink !== activeUid && verifiedLink !== 'agency-master-owner'
                ? verifiedLink
                : activeUid!;
            if (targetWorkspace !== lastSubscribedDataUid) {
              lastSubscribedDataUid = targetWorkspace;
              setDataOwnerUid(targetWorkspace);
            }
          } else if (activeUserObj) {
            // When no canonical /users/{auth.uid} document exists, create
            // only an isolated independent workspace. Do not copy an
            // employee or owner profile from a different user with the same
            // email, and do not create the privileged Master role.
            try {
              const profile = await getOrCreateUserProfile(activeUserObj);
              setUserProfile(profile);
              if (activeUid !== lastSubscribedDataUid) {
                lastSubscribedDataUid = activeUid!;
                setDataOwnerUid(activeUid!);
              }
            } catch (error) {
              console.error('Falha ao inicializar o perfil isolado:', error);
              setUserProfile(null);
            }
          }
        });
        unsubs.push(unsubProfile);
      } else {
        setUserProfile(null);
        setDataOwnerUid(null);
      }
    };

    const unsubscribeAuth = onAuthStateChanged(auth, () => {
      resolveActiveUser();
    });

    const handleCustomSessionChange = () => {
      resolveActiveUser();
    };

    window.addEventListener('agencyos_session_changed', handleCustomSessionChange);
    // The Firebase Auth listener resolves the initial session when ready.

    return () => {
      unsubscribeAuth();
      window.removeEventListener('agencyos_session_changed', handleCustomSessionChange);
      clearSubscriptions();
    };
  }, []);

  // Escutas por-tela (item 3): só as coleções da tela aberta ficam ativas.
  // Ao trocar de tela as escutas anteriores são canceladas; os dados já
  // carregados ficam em cache no state (sem tela em branco ao voltar).
  useEffect(() => {
    if (!dataOwnerUid) return;
    const collections = VIEW_COLLECTIONS[state.activeView] || [];
    const unsubs = collections.map((collectionName) =>
      subscribeToUserCollection(
        dataOwnerUid,
        collectionName,
        (items: unknown[]) => {
          setState((prev) => ({ ...prev, [collectionName]: items }) as AppState);
        },
        undefined,
        { limitCount: DATA_COLLECTION_LIMIT }
      )
    );
    return () => {
      unsubs.forEach((fn) => {
        try {
          fn();
        } catch (e) {
          console.warn('Error clearing sub:', e);
        }
      });
    };
  }, [dataOwnerUid, state.activeView]);

  // O modal Bater Ponto abre de qualquer tela e precisa dos registros de
  // ponto + escalas; assina os dois enquanto estiver aberto (fora do ponto).
  useEffect(() => {
    if (!showPunchModal || !dataOwnerUid || state.activeView === 'ponto') return;
    const unsubs = (['timeClockRecords', 'employeeWorkSchedules'] as const).map((collectionName) =>
      subscribeToUserCollection(
        dataOwnerUid,
        collectionName,
        (items: unknown[]) => {
          setState((prev) => ({ ...prev, [collectionName]: items }) as AppState);
        },
        undefined,
        { limitCount: DATA_COLLECTION_LIMIT }
      )
    );
    return () => {
      unsubs.forEach((fn) => {
        try {
          fn();
        } catch (e) {
          console.warn('Error clearing sub:', e);
        }
      });
    };
  }, [showPunchModal, dataOwnerUid, state.activeView]);

  // Sininho: libera o áudio na primeira interação (regra de autoplay) e
  // toca o som quando chega mensagem nova de outra pessoa.
  useEffect(() => {
    ensureNotificationAudioUnlocked();
  }, []);
  const seenChatMessageIdsRef = useRef<Set<string>>(new Set());
  const chatSoundPrimedRef = useRef(false);
  useEffect(() => {
    const messages = state.chatMessages || [];
    if (!chatSoundPrimedRef.current) {
      // Primeira carga: marca tudo como visto sem tocar som.
      seenChatMessageIdsRef.current = new Set(messages.map((m) => m.id));
      chatSoundPrimedRef.current = true;
      return;
    }
    const freshFromOthers = messages.filter(
      (m) => !m.isDeleted && m.senderUid && m.senderUid !== user?.uid && !seenChatMessageIdsRef.current.has(m.id)
    );
    messages.forEach((m) => seenChatMessageIdsRef.current.add(m.id));
    // Nunca toca para mensagem enviada pelo próprio usuário.
    if (freshFromOthers.length > 0) {
      playNotificationSound();
    }
  }, [state.chatMessages, user?.uid]);

  // Mensagens de chat não lidas, de outras pessoas, para o sininho.
  const myEmailForChat = (userProfile?.email || user?.email || '').toLowerCase().trim();
  const unreadChatNotifications: ChatNotificationItem[] = useMemo(() => {
    if (!myEmailForChat) return [];
    return (state.chatMessages || [])
      .filter(
        (m) =>
          !m.isDeleted &&
          m.senderUid &&
          m.senderUid !== user?.uid &&
          !(m.readBy && m.readBy[myEmailForChat])
      )
      .sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''))
      .slice(0, 8)
      .map((m) => ({
        id: m.id,
        channelId: m.channelId,
        senderUid: m.senderUid,
        senderName: m.senderName || 'Equipe',
        senderEmail: m.senderEmail || '',
        text: m.type === 'text' ? m.text : m.type === 'image' ? '📷 Enviou uma imagem' : m.type === 'audio' ? '🎙️ Enviou um áudio' : m.text,
        createdAt: m.createdAt || '',
      }));
  }, [state.chatMessages, myEmailForChat, user?.uid]);

  const handleOpenChatNotification = (notification: ChatNotificationItem) => {
    setPendingChatChannel({
      channelId: notification.channelId,
      directEmail: notification.channelId.startsWith('dm_') ? notification.senderEmail : undefined,
    });
    setView('chat');
    void handleMarkChannelAsRead(notification.channelId);
  };

  // Determine if Trial is expired
  const isTrialExpired =
    userProfile?.plan === 'Trial Gratuito' &&
    userProfile?.trialEndsAt &&
    Date.now() >= userProfile.trialEndsAt;

  const setView = (view: ViewType) => {
    // 'technical-docs' não é uma tela: é só o modal de documentação.
    // Abrir o modal e manter a tela atual em vez de cair no main vazio.
    if ((view as string) === 'technical-docs') {
      setShowDocsModal(true);
      return;
    }
    const targetView = (view as string) === 'studio-agency' ? 'designer' : view;
    const current = activeViewRef.current;
    if (targetView === 'landing') {
      setNavHistory([]);
    } else if (
      current !== targetView &&
      current !== 'landing' &&
      current !== 'trial-signup'
    ) {
      setNavHistory((hist) => [...hist.slice(-19), current]);
    }
    setState((prev) => ({ ...prev, activeView: targetView }));
  };

  const goBack = () => {
    const previous = navHistory[navHistory.length - 1];
    setNavHistory((hist) => hist.slice(0, -1));
    setState((prev) => ({ ...prev, activeView: previous || 'dashboard' }));
  };
  const previousView = navHistory[navHistory.length - 1];
  const previousViewName =
    ALL_SYSTEM_MODULES.find((m) => m.id === previousView)?.name ||
    (previousView === 'empresas' ? 'Empresas' : 'Visão geral');
  // Estado persistido pode trazer 'technical-docs' ou 'studio-agency'
  // sem passar pelo setView: resolve aqui em vez de cair no main vazio.
  useEffect(() => {
    if (state.activeView === 'technical-docs') {
      setShowDocsModal(true);
      setState((prev) => ({ ...prev, activeView: 'dashboard' }));
    } else if ((state.activeView as string) === 'studio-agency') {
      setState((prev) => ({ ...prev, activeView: 'designer' }));
    }
  }, [state.activeView]);
  useEffect(() => {
    const query = new URLSearchParams(window.location.search);
    const gmailReturn = query.get('copilot');
    if (gmailReturn === 'gmail-connected' || gmailReturn === 'gmail-error') {
      setView('ia-consultora');
      // Keep the status query until Copilot displays its result on this tab.
    }
  }, []);


  const handleOpenAuth = (mode: 'login' | 'signup') => {
    setAuthModalMode(mode);
    setShowAuthModal(true);
  };

  const handleStartTrial = async (data: { name: string; email: string; agencyName: string }) => {
    // If user is logged in, update agencyName directly
    if (user) {
      await getOrCreateUserProfile(user, data.agencyName);
      setView('dashboard');
    } else {
      // Open signup auth modal
      handleOpenAuth('signup');
    }
  };

  // Helper to resolve workspace UID (shared for agency staff, strictly isolated for independent companies/clients)
  const getWorkspaceTargetUid = () => {
    // If the user is an employee belonging to an agency/company owner
    if (userProfile?.userType === 'employee' && userProfile?.agencyOwnerUid) {
      return userProfile.agencyOwnerUid;
    }
    // Independent company CEO or client: isolated to their own UID
    return userProfile?.uid || user?.uid || null;
  };

  // Realtime Firestore CRUD Handlers
  const handleAddKPIPeriod = async (period: any) => {
    const newItem = { ...period, id: period.id || `kpi-${Date.now()}` };
    setState((prev) => ({
      ...prev,
      kpiPeriods: [...prev.kpiPeriods, newItem],
    }));
    const targetUid = getWorkspaceTargetUid();
    if (targetUid) {
      await addCollectionItem(targetUid, 'kpiPeriods', newItem);
    }
  };

  const handleDeleteKPIPeriod = async (id: string) => {
    setState((prev) => ({
      ...prev,
      kpiPeriods: prev.kpiPeriods.filter((k) => k.id !== id),
    }));
    const targetUid = getWorkspaceTargetUid();
    if (targetUid) {
      await deleteCollectionItem(targetUid, 'kpiPeriods', id);
    }
  };

  const handleAddTransaction = async (t: any) => {
    const newItem = { ...t, id: t.id || `tx-${Date.now()}` };
    setState((prev) => ({
      ...prev,
      transactions: [newItem, ...prev.transactions],
    }));
    const targetUid = getWorkspaceTargetUid();
    if (targetUid) {
      await addCollectionItem(targetUid, 'transactions', newItem);
    }
  };

  const handleDeleteTransaction = async (id: string) => {
    setState((prev) => ({
      ...prev,
      transactions: prev.transactions.filter((t) => t.id !== id),
    }));
    const targetUid = getWorkspaceTargetUid();
    if (targetUid) {
      await deleteCollectionItem(targetUid, 'transactions', id);
    }
  };

  const handleAddCampaign = async (c: any) => {
    const newItem = { ...c, id: c.id || `camp-${Date.now()}` };
    setState((prev) => ({
      ...prev,
      campaigns: [...prev.campaigns, newItem],
    }));
    const targetUid = getWorkspaceTargetUid();
    if (targetUid) {
      await addCollectionItem(targetUid, 'campaigns', newItem);
    }
  };

  const handleUpdateCampaign = async (id: string, updates: any) => {
    setState((prev) => ({
      ...prev,
      campaigns: prev.campaigns.map((c) => (c.id === id ? { ...c, ...updates } : c)),
    }));
    const targetUid = getWorkspaceTargetUid();
    if (targetUid) {
      await updateCollectionItem(targetUid, 'campaigns', id, updates);
    }
  };

  const handleDeleteCampaign = async (id: string) => {
    setState((prev) => ({
      ...prev,
      campaigns: prev.campaigns.filter((c) => c.id !== id),
    }));
    const targetUid = getWorkspaceTargetUid();
    if (targetUid) {
      await deleteCollectionItem(targetUid, 'campaigns', id);
    }
  };

  const handleAddSocialPost = async (post: any) => {
    const newItem = { ...post, id: post.id || `post-${Date.now()}` };
    setState((prev) => ({
      ...prev,
      socialPosts: [newItem, ...prev.socialPosts],
    }));
    const targetUid = getWorkspaceTargetUid();
    if (targetUid) {
      await addCollectionItem(targetUid, 'socialPosts', newItem);
    }
  };

  const handleDeleteSocialPost = async (id: string) => {
    setState((prev) => ({
      ...prev,
      socialPosts: prev.socialPosts.filter((p) => p.id !== id),
    }));
    const targetUid = getWorkspaceTargetUid();
    if (targetUid) {
      await deleteCollectionItem(targetUid, 'socialPosts', id);
    }
  };

  const handleAddStockItem = async (item: any) => {
    const newItem = { ...item, id: item.id || `stock-${Date.now()}` };
    setState((prev) => ({
      ...prev,
      stockItems: [...prev.stockItems, newItem],
    }));
    const targetUid = getWorkspaceTargetUid();
    if (targetUid) {
      await addCollectionItem(targetUid, 'stockItems', newItem);
    }
  };

  const handleDeleteStockItem = async (id: string) => {
    setState((prev) => ({
      ...prev,
      stockItems: prev.stockItems.filter((i) => i.id !== id),
    }));
    const targetUid = getWorkspaceTargetUid();
    if (targetUid) {
      await deleteCollectionItem(targetUid, 'stockItems', id);
    }
  };

  const handleUpdateStockItem = async (id: string, updates: any) => {
    setState((prev) => ({
      ...prev,
      stockItems: prev.stockItems.map((i) => (i.id === id ? { ...i, ...updates } : i)),
    }));
    const targetUid = getWorkspaceTargetUid();
    if (targetUid) {
      await updateCollectionItem(targetUid, 'stockItems', id, updates);
    }
  };

  const handleAddTask = async (task: any) => {
    const newItem = { ...task, id: task.id || `task-${Date.now()}` };
    setState((prev) => ({
      ...prev,
      tasks: [...prev.tasks, newItem],
    }));
    const targetUid = getWorkspaceTargetUid();
    if (targetUid) {
      await addCollectionItem(targetUid, 'tasks', newItem);
    }
  };

  const handleUpdateTaskStatus = async (id: string, status: any) => {
    setState((prev) => ({
      ...prev,
      tasks: prev.tasks.map((t) => (t.id === id ? { ...t, status } : t)),
    }));
    const targetUid = getWorkspaceTargetUid();
    if (targetUid) {
      await updateCollectionItem(targetUid, 'tasks', id, { status });
    }
  };

  const handleUpdateTask = async (id: string, updates: any) => {
    setState((prev) => ({
      ...prev,
      tasks: prev.tasks.map((t) => (t.id === id ? { ...t, ...updates } : t)),
    }));
    const targetUid = getWorkspaceTargetUid();
    if (targetUid) {
      await updateCollectionItem(targetUid, 'tasks', id, updates);
    }
  };

  const handleDeleteTask = async (id: string) => {
    setState((prev) => ({
      ...prev,
      tasks: prev.tasks.filter((t) => t.id !== id),
    }));
    const targetUid = getWorkspaceTargetUid();
    if (targetUid) {
      await deleteCollectionItem(targetUid, 'tasks', id);
    }
  };

  const handleAddLead = async (lead: any) => {
    const newItem = { ...lead, id: lead.id || `lead-${Date.now()}` };
    setState((prev) => ({
      ...prev,
      leads: [newItem, ...prev.leads],
    }));
    const targetUid = getWorkspaceTargetUid();
    if (targetUid) {
      await addCollectionItem(targetUid, 'leads', newItem);
    }
  };

  const handleUpdateLeadStatus = async (id: string, status: any) => {
    setState((prev) => ({
      ...prev,
      leads: prev.leads.map((l) => (l.id === id ? { ...l, status } : l)),
    }));
    const targetUid = getWorkspaceTargetUid();
    if (targetUid) {
      await updateCollectionItem(targetUid, 'leads', id, { status });
    }
  };

  const handleDeleteLead = async (id: string) => {
    setState((prev) => ({
      ...prev,
      leads: prev.leads.filter((l) => l.id !== id),
    }));
    const targetUid = getWorkspaceTargetUid();
    if (targetUid) {
      await deleteCollectionItem(targetUid, 'leads', id);
    }
  };

  const handleAddEvent = async (ev: any) => {
    const newItem = { ...ev, id: ev.id || `ev-${Date.now()}` };
    setState((prev) => ({
      ...prev,
      events: [...prev.events, newItem],
    }));
    const targetUid = getWorkspaceTargetUid();
    if (targetUid) {
      await addCollectionItem(targetUid, 'events', newItem);
    }
  };

  const handleDeleteEvent = async (id: string) => {
    setState((prev) => ({
      ...prev,
      events: prev.events.filter((e) => e.id !== id),
    }));
    const targetUid = getWorkspaceTargetUid();
    if (targetUid) {
      await deleteCollectionItem(targetUid, 'events', id);
    }
  };

  // Design Hub Handlers
  const handleAddDesignProject = async (proj: any) => {
    const newItem = { ...proj, id: proj.id || `des-${Date.now()}` };
    setState((prev) => ({
      ...prev,
      designProjects: [newItem, ...(prev.designProjects || [])],
    }));
    const targetUid = getWorkspaceTargetUid();
    if (targetUid) {
      await addCollectionItem(targetUid, 'designProjects', newItem);
    }
  };

  const handleUpdateDesignProject = async (id: string, data: any) => {
    setState((prev) => ({
      ...prev,
      designProjects: (prev.designProjects || []).map((p) =>
        p.id === id ? { ...p, ...data } : p
      ),
    }));
    const targetUid = getWorkspaceTargetUid();
    if (targetUid) {
      await updateCollectionItem(targetUid, 'designProjects', id, data);
    }
  };

  const handleDeleteDesignProject = async (id: string) => {
    setState((prev) => ({
      ...prev,
      designProjects: (prev.designProjects || []).filter((p) => p.id !== id),
    }));
    const targetUid = getWorkspaceTargetUid();
    if (targetUid) {
      await deleteCollectionItem(targetUid, 'designProjects', id);
    }
  };

  const handleAddDesignFolder = async (folder: any) => {
    const newItem = { ...folder, id: folder.id || `fold-${Date.now()}` };
    setState((prev) => ({
      ...prev,
      designFolders: [newItem, ...(prev.designFolders || [])],
    }));
    const targetUid = getWorkspaceTargetUid();
    if (targetUid) {
      await addCollectionItem(targetUid, 'designFolders', newItem);
    }
  };

  const handleAddDesignBriefing = async (briefing: any) => {
    const newItem = { ...briefing, id: briefing.id || `brief-${Date.now()}` };
    setState((prev) => ({
      ...prev,
      designBriefings: [newItem, ...(prev.designBriefings || [])],
    }));
    const targetUid = getWorkspaceTargetUid();
    if (targetUid) {
      await addCollectionItem(targetUid, 'designBriefings', newItem);
    }
  };

  const handleUpdateDesignBriefing = async (id: string, data: any) => {
    setState((prev) => ({
      ...prev,
      designBriefings: (prev.designBriefings || []).map((b) =>
        b.id === id ? { ...b, ...data } : b
      ),
    }));
    const targetUid = getWorkspaceTargetUid();
    if (targetUid) {
      await updateCollectionItem(targetUid, 'designBriefings', id, data);
    }
  };

  const handleAddDesignPackage = async (pkg: any) => {
    const newItem = { ...pkg, id: pkg.id || `pack-${Date.now()}` };
    setState((prev) => ({
      ...prev,
      designPackages: [newItem, ...(prev.designPackages || [])],
    }));
    const targetUid = getWorkspaceTargetUid();
    if (targetUid) {
      await addCollectionItem(targetUid, 'designPackages', newItem);
    }
  };

  const handleUpdateDesignPackage = async (id: string, data: any) => {
    setState((prev) => ({
      ...prev,
      designPackages: (prev.designPackages || []).map((p) =>
        p.id === id ? { ...p, ...data } : p
      ),
    }));
    const targetUid = getWorkspaceTargetUid();
    if (targetUid) {
      await updateCollectionItem(targetUid, 'designPackages', id, data);
    }
  };

  const handleAddDesignComment = async (comment: any) => {
    const newItem = { ...comment, id: comment.id || `com-${Date.now()}` };
    setState((prev) => ({
      ...prev,
      designComments: [...(prev.designComments || []), newItem],
    }));
    const targetUid = getWorkspaceTargetUid();
    if (targetUid) {
      await addCollectionItem(targetUid, 'designComments', newItem);
    }
  };

  const handleDeleteDesignFolder = async (id: string) => {
    setState((prev) => ({
      ...prev,
      designFolders: (prev.designFolders || []).filter((f) => f.id !== id),
    }));
    const targetUid = getWorkspaceTargetUid();
    if (targetUid) {
      await deleteCollectionItem(targetUid, 'designFolders', id);
    }
  };

  const handleDeleteDesignBriefing = async (id: string) => {
    setState((prev) => ({
      ...prev,
      designBriefings: (prev.designBriefings || []).filter((b) => b.id !== id),
    }));
    const targetUid = getWorkspaceTargetUid();
    if (targetUid) {
      await deleteCollectionItem(targetUid, 'designBriefings', id);
    }
  };

  const handleDeleteDesignPackage = async (id: string) => {
    setState((prev) => ({
      ...prev,
      designPackages: (prev.designPackages || []).filter((p) => p.id !== id),
    }));
    const targetUid = getWorkspaceTargetUid();
    if (targetUid) {
      await deleteCollectionItem(targetUid, 'designPackages', id);
    }
  };

  const handleDeleteDesignComment = async (id: string) => {
    setState((prev) => ({
      ...prev,
      designComments: (prev.designComments || []).filter((c) => c.id !== id),
    }));
    const targetUid = getWorkspaceTargetUid();
    if (targetUid) {
      await deleteCollectionItem(targetUid, 'designComments', id);
    }
  };

  const handleClearAllDesignData = async () => {
    const targetUid = getWorkspaceTargetUid();
    if (targetUid) {
      if (state.designProjects && state.designProjects.length > 0) {
        await batchDeleteCollectionItems(targetUid, 'designProjects', state.designProjects.map((p) => p.id));
      }
      if (state.designFolders && state.designFolders.length > 0) {
        await batchDeleteCollectionItems(targetUid, 'designFolders', state.designFolders.map((f) => f.id));
      }
      if (state.designBriefings && state.designBriefings.length > 0) {
        await batchDeleteCollectionItems(targetUid, 'designBriefings', state.designBriefings.map((b) => b.id));
      }
      if (state.designPackages && state.designPackages.length > 0) {
        await batchDeleteCollectionItems(targetUid, 'designPackages', state.designPackages.map((pkg) => pkg.id));
      }
      if (state.designComments && state.designComments.length > 0) {
        await batchDeleteCollectionItems(targetUid, 'designComments', state.designComments.map((c) => c.id));
      }
    }
    setState((prev) => ({
      ...prev,
      designProjects: [],
      designFolders: [],
      designBriefings: [],
      designPackages: [],
      designComments: [],
    }));
  };

  // Marketing Hub Handlers
  const handleAddMarketingCampaign = async (campaign: any) => {
    const newItem = { ...campaign, id: campaign.id || `mkt-c-${Date.now()}` };
    setState((prev) => ({
      ...prev,
      marketingCampaigns: [newItem, ...(prev.marketingCampaigns || [])],
    }));
    const targetUid = getWorkspaceTargetUid();
    if (targetUid) {
      await addCollectionItem(targetUid, 'marketingCampaigns', newItem);
    }
  };

  const handleUpdateMarketingCampaign = async (id: string, data: any) => {
    setState((prev) => ({
      ...prev,
      marketingCampaigns: (prev.marketingCampaigns || []).map((c) =>
        c.id === id ? { ...c, ...data } : c
      ),
    }));
    const targetUid = getWorkspaceTargetUid();
    if (targetUid) {
      await updateCollectionItem(targetUid, 'marketingCampaigns', id, data);
    }
  };

  const handleDeleteMarketingCampaign = async (id: string) => {
    setState((prev) => ({
      ...prev,
      marketingCampaigns: (prev.marketingCampaigns || []).filter((c) => c.id !== id),
    }));
    const targetUid = getWorkspaceTargetUid();
    if (targetUid) {
      await deleteCollectionItem(targetUid, 'marketingCampaigns', id);
    }
  };

  const handleAddMarketingEditorial = async (item: any) => {
    const newItem = { ...item, id: item.id || `mkt-e-${Date.now()}` };
    setState((prev) => ({
      ...prev,
      marketingEditorials: [newItem, ...(prev.marketingEditorials || [])],
    }));
    const targetUid = getWorkspaceTargetUid();
    if (targetUid) {
      await addCollectionItem(targetUid, 'marketingEditorials', newItem);
    }
  };

  const handleUpdateMarketingEditorial = async (id: string, data: any) => {
    setState((prev) => ({
      ...prev,
      marketingEditorials: (prev.marketingEditorials || []).map((e) =>
        e.id === id ? { ...e, ...data } : e
      ),
    }));
    const targetUid = getWorkspaceTargetUid();
    if (targetUid) {
      await updateCollectionItem(targetUid, 'marketingEditorials', id, data);
    }
  };

  const handleDeleteMarketingEditorial = async (id: string) => {
    setState((prev) => ({
      ...prev,
      marketingEditorials: (prev.marketingEditorials || []).filter((e) => e.id !== id),
    }));
    const targetUid = getWorkspaceTargetUid();
    if (targetUid) {
      await deleteCollectionItem(targetUid, 'marketingEditorials', id);
    }
  };

  const handleAddMarketingFunnel = async (funnel: any) => {
    const newItem = { ...funnel, id: funnel.id || `mkt-f-${Date.now()}` };
    setState((prev) => ({
      ...prev,
      marketingFunnels: [newItem, ...(prev.marketingFunnels || [])],
    }));
    const targetUid = getWorkspaceTargetUid();
    if (targetUid) {
      await addCollectionItem(targetUid, 'marketingFunnels', newItem);
    }
  };

  const handleUpdateMarketingFunnel = async (id: string, data: any) => {
    setState((prev) => ({
      ...prev,
      marketingFunnels: (prev.marketingFunnels || []).map((f) =>
        f.id === id ? { ...f, ...data } : f
      ),
    }));
    const targetUid = getWorkspaceTargetUid();
    if (targetUid) {
      await updateCollectionItem(targetUid, 'marketingFunnels', id, data);
    }
  };

  const handleDeleteMarketingFunnel = async (id: string) => {
    setState((prev) => ({
      ...prev,
      marketingFunnels: (prev.marketingFunnels || []).filter((f) => f.id !== id),
    }));
    const targetUid = getWorkspaceTargetUid();
    if (targetUid) {
      await deleteCollectionItem(targetUid, 'marketingFunnels', id);
    }
  };

  const handleAddMarketingEmailFlow = async (flow: any) => {
    const newItem = { ...flow, id: flow.id || `mkt-ef-${Date.now()}` };
    setState((prev) => ({
      ...prev,
      marketingEmailFlows: [newItem, ...(prev.marketingEmailFlows || [])],
    }));
    const targetUid = getWorkspaceTargetUid();
    if (targetUid) {
      await addCollectionItem(targetUid, 'marketingEmailFlows', newItem);
    }
  };

  const handleUpdateMarketingEmailFlow = async (id: string, data: any) => {
    setState((prev) => ({
      ...prev,
      marketingEmailFlows: (prev.marketingEmailFlows || []).map((ef) =>
        ef.id === id ? { ...ef, ...data } : ef
      ),
    }));
    const targetUid = getWorkspaceTargetUid();
    if (targetUid) {
      await updateCollectionItem(targetUid, 'marketingEmailFlows', id, data);
    }
  };

  const handleDeleteMarketingEmailFlow = async (id: string) => {
    setState((prev) => ({
      ...prev,
      marketingEmailFlows: (prev.marketingEmailFlows || []).filter((ef) => ef.id !== id),
    }));
    const targetUid = getWorkspaceTargetUid();
    if (targetUid) {
      await deleteCollectionItem(targetUid, 'marketingEmailFlows', id);
    }
  };

  const handleAddMarketingCopyScript = async (copy: any) => {
    const newItem = { ...copy, id: copy.id || `mkt-cp-${Date.now()}` };
    setState((prev) => ({
      ...prev,
      marketingCopies: [newItem, ...(prev.marketingCopies || [])],
    }));
    const targetUid = getWorkspaceTargetUid();
    if (targetUid) {
      await addCollectionItem(targetUid, 'marketingCopies', newItem);
    }
  };

  const handleUpdateMarketingCopyScript = async (id: string, data: any) => {
    setState((prev) => ({
      ...prev,
      marketingCopies: (prev.marketingCopies || []).map((cp) =>
        cp.id === id ? { ...cp, ...data } : cp
      ),
    }));
    const targetUid = getWorkspaceTargetUid();
    if (targetUid) {
      await updateCollectionItem(targetUid, 'marketingCopies', id, data);
    }
  };

  const handleDeleteMarketingCopyScript = async (id: string) => {
    setState((prev) => ({
      ...prev,
      marketingCopies: (prev.marketingCopies || []).filter((cp) => cp.id !== id),
    }));
    const targetUid = getWorkspaceTargetUid();
    if (targetUid) {
      await deleteCollectionItem(targetUid, 'marketingCopies', id);
    }
  };

  const handleClearAllMarketingData = async () => {
    const targetUid = getWorkspaceTargetUid();
    if (targetUid) {
      if (state.marketingCampaigns && state.marketingCampaigns.length > 0) {
        await batchDeleteCollectionItems(targetUid, 'marketingCampaigns', state.marketingCampaigns.map((c) => c.id));
      }
      if (state.marketingEditorials && state.marketingEditorials.length > 0) {
        await batchDeleteCollectionItems(targetUid, 'marketingEditorials', state.marketingEditorials.map((e) => e.id));
      }
      if (state.marketingFunnels && state.marketingFunnels.length > 0) {
        await batchDeleteCollectionItems(targetUid, 'marketingFunnels', state.marketingFunnels.map((f) => f.id));
      }
      if (state.marketingEmailFlows && state.marketingEmailFlows.length > 0) {
        await batchDeleteCollectionItems(targetUid, 'marketingEmailFlows', state.marketingEmailFlows.map((ef) => ef.id));
      }
      if (state.marketingCopies && state.marketingCopies.length > 0) {
        await batchDeleteCollectionItems(targetUid, 'marketingCopies', state.marketingCopies.map((cp) => cp.id));
      }
    }
    setState((prev) => ({
      ...prev,
      marketingCampaigns: [],
      marketingEditorials: [],
      marketingFunnels: [],
      marketingEmailFlows: [],
      marketingCopies: [],
    }));
  };

  // Employee Work Schedules Handlers
  const handleSaveEmployeeSchedule = async (schedule: any) => {
    const existing = (state.employeeWorkSchedules || []).find(
      (s) => s.id === schedule.id || s.userEmail.toLowerCase() === schedule.userEmail.toLowerCase()
    );
    const targetUid = getWorkspaceTargetUid();

    if (existing) {
      const updatedSchedule = { ...existing, ...schedule, updatedAt: new Date().toISOString() };
      setState((prev) => ({
        ...prev,
        employeeWorkSchedules: (prev.employeeWorkSchedules || []).map((s) =>
          s.id === existing.id ? updatedSchedule : s
        ),
      }));
      if (targetUid) {
        await updateCollectionItem(targetUid, 'employeeWorkSchedules', existing.id, updatedSchedule);
      }
    } else {
      const newSchedule = {
        ...schedule,
        id: schedule.id || `sched-${Date.now()}`,
        updatedAt: new Date().toISOString(),
      };
      setState((prev) => ({
        ...prev,
        employeeWorkSchedules: [...(prev.employeeWorkSchedules || []), newSchedule],
      }));
      if (targetUid) {
        await addCollectionItem(targetUid, 'employeeWorkSchedules', newSchedule);
      }
    }
  };

  const handleDeleteEmployeeSchedule = async (id: string) => {
    setState((prev) => ({
      ...prev,
      employeeWorkSchedules: (prev.employeeWorkSchedules || []).filter((s) => s.id !== id),
    }));
    const targetUid = getWorkspaceTargetUid();
    if (targetUid) {
      await deleteCollectionItem(targetUid, 'employeeWorkSchedules', id);
    }
  };

  // Time Clock & Attendance Handlers
  const handlePunchTimeClock = async (record: any) => {
    const newItem = { ...record, id: record.id || `punch-${Date.now()}` };
    setState((prev) => ({
      ...prev,
      timeClockRecords: [newItem, ...(prev.timeClockRecords || [])],
    }));
    const targetUid = getWorkspaceTargetUid();
    if (targetUid) {
      await addCollectionItem(targetUid, 'timeClockRecords', newItem);
    }
  };

  const handleDeleteTimeClockRecord = async (id: string) => {
    setState((prev) => ({
      ...prev,
      timeClockRecords: (prev.timeClockRecords || []).filter((r) => r.id !== id),
    }));
    const targetUid = getWorkspaceTargetUid();
    if (targetUid) {
      await deleteCollectionItem(targetUid, 'timeClockRecords', id);
    }
  };

  const handleUpdateTimeClockRecord = async (id: string, updatedData: Partial<TimeClockRecord>) => {
    setState((prev) => ({
      ...prev,
      timeClockRecords: (prev.timeClockRecords || []).map((r) =>
        r.id === id ? { ...r, ...updatedData } : r
      ),
    }));
    const targetUid = getWorkspaceTargetUid();
    if (targetUid) {
      await updateCollectionItem(targetUid, 'timeClockRecords', id, updatedData);
    }
  };


  // Correção de ponto: funcionário pede, gestor aprova. A batida original
  // nunca muda; aprovação grava lançamento novo ligado ao original.
  const handleRequestPontoCorrection = async (request: any) => {
    setState((prev) => ({ ...prev, pontoCorrections: [request, ...(prev.pontoCorrections || [])] }));
    const targetUid = getWorkspaceTargetUid();
    if (targetUid) await addCollectionItem(targetUid, 'pontoCorrections', request);
  };

  const handleDecidePontoCorrection = async (request: any, approved: boolean) => {
    const decided = {
      ...request,
      status: approved ? 'aprovada' : 'recusada',
      decidedBy: userProfile?.name || userProfile?.email || 'Gestor',
      decidedAt: new Date().toISOString(),
    };
    setState((prev) => ({
      ...prev,
      pontoCorrections: (prev.pontoCorrections || []).map((c) => (c.id === request.id ? decided : c)),
    }));
    const targetUid = getWorkspaceTargetUid();
    if (targetUid) await updateCollectionItem(targetUid, 'pontoCorrections', request.id, decided);
    if (approved) {
      const original = (state.timeClockRecords || []).find((r) => r.id === request.originalRecordId) || null;
      await handlePunchTimeClock(buildCorrectionRecord(decided, original, decided.decidedBy, decided.decidedAt));
    }
  };

  // Leadership Goals Handlers
  const handleAddLeadershipGoal = async (goal: any) => {
    const newItem = { ...goal, id: goal.id || `goal-${Date.now()}` };
    setState((prev) => ({
      ...prev,
      leadershipGoals: [newItem, ...(prev.leadershipGoals || [])],
    }));
    const targetUid = getWorkspaceTargetUid();
    if (targetUid) {
      await addCollectionItem(targetUid, 'leadershipGoals', newItem);
    }
  };

  const handleUpdateLeadershipGoal = async (id: string, data: any) => {
    setState((prev) => ({
      ...prev,
      leadershipGoals: (prev.leadershipGoals || []).map((g) =>
        g.id === id ? { ...g, ...data } : g
      ),
    }));
    const targetUid = getWorkspaceTargetUid();
    if (targetUid) {
      await updateCollectionItem(targetUid, 'leadershipGoals', id, data);
    }
  };

  const handleDeleteLeadershipGoal = async (id: string) => {
    setState((prev) => ({
      ...prev,
      leadershipGoals: (prev.leadershipGoals || []).filter((g) => g.id !== id),
    }));
    const targetUid = getWorkspaceTargetUid();
    if (targetUid) {
      await deleteCollectionItem(targetUid, 'leadershipGoals', id);
    }
  };

  // Leadership Notices Handlers
  const handleAddLeadershipNotice = async (notice: any) => {
    const newItem = { ...notice, id: notice.id || `notice-${Date.now()}` };
    setState((prev) => ({
      ...prev,
      leadershipNotices: [newItem, ...(prev.leadershipNotices || [])],
    }));
    const targetUid = getWorkspaceTargetUid();
    if (targetUid) {
      await addCollectionItem(targetUid, 'leadershipNotices', newItem);
    }
  };

  const handleDeleteLeadershipNotice = async (id: string) => {
    setState((prev) => ({
      ...prev,
      leadershipNotices: (prev.leadershipNotices || []).filter((n) => n.id !== id),
    }));
    const targetUid = getWorkspaceTargetUid();
    if (targetUid) {
      await deleteCollectionItem(targetUid, 'leadershipNotices', id);
    }
  };

  // -------------------------------------------------------------
  // PROSPECTION MODULE HANDLERS (Demandas & Contratos Fechados)
  // -------------------------------------------------------------
  const handleAddProspectionDemand = async (
    demandData: Omit<ProspectionDemand, 'id' | 'createdAt'>
  ) => {
    const newDemand: ProspectionDemand = {
      ...demandData,
      id: `dem-${Date.now()}`,
      createdAt: new Date().toISOString(),
    };
    setState((prev) => ({
      ...prev,
      prospectionDemands: [newDemand, ...(prev.prospectionDemands || [])],
    }));
    const targetUid = getWorkspaceTargetUid();
    if (targetUid) {
      await addCollectionItem(targetUid, 'prospectionDemands', newDemand);
    }
  };

  const handleUpdateProspectionDemand = async (
    id: string,
    updatedData: Partial<ProspectionDemand>
  ) => {
    setState((prev) => ({
      ...prev,
      prospectionDemands: (prev.prospectionDemands || []).map((d) =>
        d.id === id ? { ...d, ...updatedData } : d
      ),
    }));
    const targetUid = getWorkspaceTargetUid();
    if (targetUid) {
      await updateCollectionItem(targetUid, 'prospectionDemands', id, updatedData);
    }
  };

  const handleDeleteProspectionDemand = async (id: string) => {
    setState((prev) => ({
      ...prev,
      prospectionDemands: (prev.prospectionDemands || []).filter((d) => d.id !== id),
    }));
    const targetUid = getWorkspaceTargetUid();
    if (targetUid) {
      await deleteCollectionItem(targetUid, 'prospectionDemands', id);
    }
  };

  const handleClaimProspectionDemand = async (id: string) => {
    const claimerName = userProfile?.name || 'Membro da Prospecção';
    const claimerEmail = userProfile?.email || '';
    const claimerRole = userProfile?.role || 'SDR / Prospecção';
    const nowIso = new Date().toISOString();
    const nowFormatted = new Date().toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' });

    const currentDemand = (state.prospectionDemands || []).find((d) => d.id === id);
    const existingNotes = currentDemand?.historyNotes || [];

    const claimNote = {
      id: `note-${Date.now()}`,
      author: claimerName,
      authorEmail: claimerEmail,
      text: `Demanda assumida por ${claimerName} (${claimerRole}). Lead adicionado ao pipeline individual.`,
      date: nowFormatted,
    };

    const updatePayload: Partial<ProspectionDemand> = {
      status: 'Assumida',
      assignedTo: claimerName,
      assignedEmail: claimerEmail,
      assignedRole: claimerRole,
      claimedAt: nowIso,
      historyNotes: [...existingNotes, claimNote],
    };

    await handleUpdateProspectionDemand(id, updatePayload);
  };

  const handleAddProspectionContract = async (
    contractData: Omit<ProspectionClosedContract, 'id' | 'createdAt'>
  ) => {
    const newContract: ProspectionClosedContract = {
      ...contractData,
      id: `deal-${Date.now()}`,
      createdAt: new Date().toISOString(),
    };

    setState((prev) => ({
      ...prev,
      prospectionContracts: [newContract, ...(prev.prospectionContracts || [])],
      // If linked to a demand, automatically mark demand as "Contrato Fechado"
      prospectionDemands: contractData.demandId
        ? (prev.prospectionDemands || []).map((d) =>
            d.id === contractData.demandId
              ? {
                  ...d,
                  status: 'Contrato Fechado' as const,
                  historyNotes: [
                    ...(d.historyNotes || []),
                    {
                      id: `note-${Date.now()}`,
                      author: contractData.closingEmployeeName,
                      authorEmail: contractData.closingEmployeeEmail,
                      text: `🎉 Contrato Fechado! Solução: ${contractData.packageName || contractData.individualService} no valor de R$ ${contractData.dealValue.toLocaleString('pt-BR')}.`,
                      date: new Date().toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' }),
                    },
                  ],
                }
              : d
          )
        : prev.prospectionDemands,
    }));

    const targetUid = getWorkspaceTargetUid();
    if (targetUid) {
      await addCollectionItem(targetUid, 'prospectionContracts', newContract);
      if (contractData.demandId) {
        await updateCollectionItem(targetUid, 'prospectionDemands', contractData.demandId, {
          status: 'Contrato Fechado',
        });
      }
    }
  };

  const handleUpdateProspectionContract = async (
    id: string,
    updatedData: Partial<ProspectionClosedContract>
  ) => {
    setState((prev) => ({
      ...prev,
      prospectionContracts: (prev.prospectionContracts || []).map((c) =>
        c.id === id ? { ...c, ...updatedData } : c
      ),
    }));
    const targetUid = getWorkspaceTargetUid();
    if (targetUid) {
      await updateCollectionItem(targetUid, 'prospectionContracts', id, updatedData);
    }
  };

  const handleDeleteProspectionContract = async (id: string) => {
    setState((prev) => ({
      ...prev,
      prospectionContracts: (prev.prospectionContracts || []).filter((c) => c.id !== id),
    }));
    const targetUid = getWorkspaceTargetUid();
    if (targetUid) {
      await deleteCollectionItem(targetUid, 'prospectionContracts', id);
    }
  };

  // Chat Handlers (Global Firestore & Realtime Sync)
  const handleSendMessage = async (msgData: Omit<ChatMessage, 'id' | 'createdAt'>) => {
    const newMsg: ChatMessage = {
      ...msgData,
      id: `msg-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`,
      createdAt: new Date().toISOString(),
    };
    setState((prev) => ({
      ...prev,
      chatMessages: [...(prev.chatMessages || []), newMsg],
    }));

    // Send to global agency collection (accessible across all logged in team members)
    await sendAgencyChatMessage(newMsg);

    // Also persist to current workspace backup
    const targetUid = getWorkspaceTargetUid();
    if (targetUid) {
      addCollectionItem(targetUid, 'chatMessages', newMsg).catch((e) => console.warn(e));
    }
  };

  const handleDeleteChatMessage = async (msgId: string) => {
    setState((prev) => ({
      ...prev,
      chatMessages: (prev.chatMessages || []).map((m) =>
        m.id === msgId ? { ...m, isDeleted: true, text: 'Mensagem apagada' } : m
      ),
    }));

    await deleteAgencyChatMessage(msgId);

    const targetUid = getWorkspaceTargetUid();
    if (targetUid) {
      updateCollectionItem(targetUid, 'chatMessages', msgId, {
        isDeleted: true,
        text: 'Mensagem apagada',
      }).catch((e) => console.warn(e));
    }
  };

  const handleCreateChatChannel = async (channelData: Omit<ChatChannel, 'id' | 'createdAt'>) => {
    const newChannel: ChatChannel = {
      ...channelData,
      id: `chan-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`,
      createdAt: new Date().toISOString(),
    };
    setState((prev) => ({
      ...prev,
      chatChannels: [...(prev.chatChannels || []), newChannel],
    }));

    await createAgencyChatChannel(newChannel);

    const targetUid = getWorkspaceTargetUid();
    if (targetUid) {
      addCollectionItem(targetUid, 'chatChannels', newChannel).catch((e) => console.warn(e));
    }
  };

  const handleMarkChannelAsRead = async (channelId: string) => {
    const myEmail = userProfile?.email || user?.email;
    if (!myEmail) return;
    const nowIso = new Date().toISOString();
    const userName = userProfile?.name || 'Membro';

    setState((prev) => {
      const msgs = prev.chatMessages || [];
      const hasUnread = msgs.some((m) => m.channelId === channelId && !m.readBy?.[myEmail]);
      if (!hasUnread) return prev;

      return {
        ...prev,
        chatMessages: msgs.map((m) => {
          if (m.channelId === channelId && !m.readBy?.[myEmail]) {
            return {
              ...m,
              readBy: {
                ...(m.readBy || {}),
                [myEmail]: { readAt: nowIso, userName },
              },
            };
          }
          return m;
        }),
      };
    });

    await markAgencyChatChannelAsRead(channelId, myEmail, userName);
  };

  // Profile Update Handler (Permanent Firestore save & Realtime sync across all views)
  const handleUpdateUserProfile = async (data: Partial<FirestoreUserProfile>) => {
    const targetUid = userProfile?.uid || user?.uid;
    const targetEmail = userProfile?.email || user?.email;

    // Optimistically update active user profile
    setUserProfile((prev) => (prev ? { ...prev, ...data } : null));

    // Optimistically update allUsers so the entire UI and Chat updates in real-time
    setAllUsers((prev) =>
      prev.map((u) => {
        if (
          (targetUid && u.uid === targetUid) ||
          (targetEmail && (u.email || '').toLowerCase().trim() === targetEmail.toLowerCase().trim())
        ) {
          return { ...u, ...data };
        }
        return u;
      })
    );

    // Save permanently to Firestore (by UID and Email)
    await updateUserProfileInFirestore(targetUid, targetEmail, data);
  };

  // Packages CRUD
  const handleSaveTechifyPackage = async (pkg: TechifyPackageOption) => {
    setState((prev) => {
      const existing = (prev.techifyPackages || []).find((p) => p.id === pkg.id);
      if (existing) {
        return {
          ...prev,
          techifyPackages: (prev.techifyPackages || []).map((p) => (p.id === pkg.id ? pkg : p)),
        };
      }
      return {
        ...prev,
        techifyPackages: [...(prev.techifyPackages || []), pkg],
      };
    });
    const targetUid = getWorkspaceTargetUid();
    if (targetUid) {
      await addCollectionItem(targetUid, 'techifyPackages', pkg);
    }
  };

  const handleDeleteTechifyPackage = async (id: string) => {
    setState((prev) => ({
      ...prev,
      techifyPackages: (prev.techifyPackages || []).filter((p) => p.id !== id),
    }));
    const targetUid = getWorkspaceTargetUid();
    if (targetUid) {
      await deleteCollectionItem(targetUid, 'techifyPackages', id);
    }
  };

  const handleSharePackageInChat = async (pkg: TechifyPackageOption) => {
    if (!userProfile) return;
    const shareMessage: Omit<ChatMessage, 'id' | 'createdAt'> = {
      channelId: 'grp_prospeccao',
      senderUid: userProfile.uid || 'usr',
      senderName: userProfile.name || 'Membro Comercial',
      senderEmail: userProfile.email || '',
      senderAvatar: userProfile.avatarUrl,
      senderDepartment: userProfile.department || 'prospeccao',
      senderRole: userProfile.role || 'Especialista em Vendas',
      text: `📦 Solução Oficial Techify: *${pkg.name}* (R$ ${pkg.suggestedPrice.toLocaleString('pt-BR')})`,
      type: 'agency_share',
      agencyShareData: {
        type: 'package',
        title: pkg.name,
        subtitle: pkg.description,
        value: `R$ ${pkg.suggestedPrice.toLocaleString('pt-BR')}`,
        statusBadge: pkg.badge || 'Solução Techify',
        targetView: 'prospection',
      },
    };
    await handleSendMessage(shareMessage);
    setView('prospection');
  };

  // Render Public Landing View
  if (state.activeView === 'landing') {
    return (
      <>
        <LandingView
          onStartTrial={() => handleOpenAuth('signup')}
          onOpenLogin={() => handleOpenAuth('login')}
          onOpenDocs={() => setShowDocsModal(true)}
        />
        {showDocsModal && <TechnicalDocsModal onClose={() => setShowDocsModal(false)} />}
        <AuthModal
          isOpen={showAuthModal}
          onClose={() => setShowAuthModal(false)}
          initialMode={authModalMode}
          onSuccess={() => setView('dashboard')}
        />
      </>
    );
  }

  // Render Trial Signup Form View
  if (state.activeView === 'trial-signup') {
    return (
      <>
        <TrialSignupView
          onStartTrial={handleStartTrial}
          onBackToLanding={() => setView('landing')}
        />
        <AuthModal
          isOpen={showAuthModal}
          onClose={() => setShowAuthModal(false)}
          initialMode={authModalMode}
          onSuccess={() => setView('dashboard')}
        />
      </>
    );
  }

  // Effective profile fallback
  const isCurrentUserMaster = isUserMasterAdmin(userProfile, userProfile?.email || user?.email);
  const effectiveProfile: FirestoreUserProfile = userProfile || {
    uid: user?.uid || (isCurrentUserMaster ? 'user-rick-marcos' : 'guest-user'),
    name: user?.displayName || (isCurrentUserMaster ? 'Marcos Henrique' : 'Usuário'),
    email: user?.email || (isCurrentUserMaster ? 'rickmarketing81@gmail.com' : ''),
    agencyName: isCurrentUserMaster ? 'Techify Agência' : 'Minha Empresa',
    role: isCurrentUserMaster ? 'CEO & Administrador Master' : 'Membro da Equipe',
    department: 'gestao',
    leadershipRole: isCurrentUserMaster ? 'lider_geral' : undefined,
    workStatus: 'online',
    plan: isCurrentUserMaster ? 'Agency' : 'Trial Gratuito',
    status: 'active',
    designRole: isCurrentUserMaster ? 'admin' : 'designer',
    canEditDesigns: true,
    canCreateDesigns: true,
    canApproveDesigns: isCurrentUserMaster,
    canPublishPosts: isCurrentUserMaster,
    canDeleteDesigns: isCurrentUserMaster,
    userType: isCurrentUserMaster ? 'employee' : 'client',
    createdAt: new Date().toISOString(),
    allowedModules: isCurrentUserMaster ? ALL_MODULE_IDS : ALL_OPERATIONAL_MODULE_IDS,
  };

  const currentEmail = userProfile?.email || user?.email || '';
  const isMasterUser = isUserMasterAdmin(userProfile || effectiveProfile, currentEmail);
  // Item 5: o banner de erro do Firestore é SÓ para o dono (Rick). Outros
  // usuários nunca veem — o erro, quando existe, é problema de regra/conta
  // e só quem pode resolver é o dono.
  const isAgencyOwner = user?.uid === AGENCY_OWNER_UID;
  const isCurrentViewLocked =
    isMasterUser
      ? false
      : !hasModuleAccess(state.activeView, userProfile || effectiveProfile, currentEmail);

  // Render Internal App Workspace
  return (
    <div className="h-dvh bg-[#06070a] text-gray-100 flex flex-col font-sans overflow-hidden selection:bg-blue-600 selection:text-white">
      {/* Top Header */}
      <HeaderNav
        agencyName={effectiveProfile.agencyName || state.organization.agencyName}
        userProfile={effectiveProfile}
        activeView={state.activeView}
        chatNotifications={unreadChatNotifications}
        onOpenChatNotification={handleOpenChatNotification}
        onToggleSidebar={() => setSidebarOpen(!sidebarOpen)}
        onOpenDocs={() => setShowDocsModal(true)}
        onOpenUpgradeModal={() => setShowUpgradeModal(true)}
        onOpenAuthModal={() => handleOpenAuth('login')}
        onOpenPunchModal={() => setShowPunchModal(true)}
        onNavigate={setView}
      />

      {/* Firestore permission errors must never advise opening the database publicly. */}
      {/* Item 5: aviso SÓ para o dono — outros usuários nunca veem. */}
      {firestorePermissionNotice && isAgencyOwner && (
        <div className="bg-amber-500/10 border-b border-amber-500/20 px-4 py-3 text-xs text-amber-200 z-30 shrink-0 flex items-center justify-between gap-3">
          <span>O Firestore negou acesso. Confira o login e as permissões da conta no Firebase.
            Não publique regras abertas.</span>
          <button onClick={() => setFirestorePermissionNotice(false)}
            className="text-amber-300 hover:text-white px-2 py-1" title="Fechar aviso">✕</button>
        </div>
      )}
      <div className="flex flex-1 relative overflow-hidden min-h-0">
        {/* Sidebar */}
        <Sidebar
          activeView={state.activeView}
          userProfile={userProfile || effectiveProfile}
          onSelectView={setView}
          isOpen={sidebarOpen}
          onClose={() => setSidebarOpen(false)}
          onLogout={async () => {
            await logoutUser();
            setView('landing');
          }}
        />

        {/* Main Content View Area */}
        <main className="flex-1 h-full min-h-0 px-4 pt-4 pb-24 sm:p-6 sm:pb-24 lg:p-8 max-w-7xl mx-auto w-full overflow-y-auto">
          {/* Trial Countdown Banner (14 Dias Grátis) */}
          {!isMasterUser &&
            !userProfile?.subscription?.isMasterAccount &&
            (userProfile?.subscription?.trialEndsAt || (userProfile as any)?.trialEndsAt) && (
              <div className="mb-4">
                <TrialCountdownBanner
                  onUpgrade={() => setShowUpgradeModal(true)}
                  trialEndsAt={
                    userProfile?.subscription?.trialEndsAt ||
                    (typeof (userProfile as any)?.trialEndsAt === 'number'
                      ? new Date((userProfile as any).trialEndsAt).toISOString()
                      : String((userProfile as any)?.trialEndsAt))
                  }
                  onExpire={() => setShowUpgradeModal(true)}
                />
              </div>
            )}

          {state.activeView !== 'dashboard' && (
            <button
              type="button"
              onClick={goBack}
              aria-label={`Voltar para ${previousViewName}`}
              className="mb-4 inline-flex min-h-11 items-center gap-2 rounded-xl border border-[#243560] bg-[#0D1834] px-4 py-2.5 text-sm font-bold text-blue-100 transition-colors hover:bg-[#142C60] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-400 cursor-pointer"
            >
              <ArrowLeft className="h-4 w-4 shrink-0" aria-hidden="true" />
              Voltar
              <span className="hidden font-medium text-blue-300/80 min-[420px]:inline">
                · {previousViewName}
              </span>
            </button>
          )}

          {isCurrentViewLocked ? (
            <LockedModuleView
              moduleId={state.activeView}
              userProfile={userProfile || effectiveProfile}
              onNavigateHome={() => setView('dashboard')}
            />
          ) : (
            <>
              {state.activeView === 'empresas' && (
                <EmpresasProcessoView
                  agencyId={dataOwnerUid || userProfile?.uid || user?.uid || 'sem-conta'}
                  userName={userProfile?.name || 'Equipe'}
                />
              )}

              {state.activeView === 'dashboard' && (
                <DashboardGeralView
                  userProfile={userProfile}
                  kpiPeriods={state.kpiPeriods}
                  transactions={state.transactions}
                  campaigns={state.campaigns}
                  leads={state.leads}
                  stockItems={state.stockItems}
                  tasks={state.tasks}
                  prospectionContracts={state.prospectionContracts}
                  onNavigate={setView}
                  onAddTask={handleAddTask}
                  onUpdateTaskStatus={handleUpdateTaskStatus}
                  onDeleteTask={handleDeleteTask}
                  onAddTransaction={handleAddTransaction}
                  onDeleteTransaction={handleDeleteTransaction}
                  onAddCampaign={handleAddCampaign}
                  onUpdateCampaign={handleUpdateCampaign}
                  onDeleteCampaign={handleDeleteCampaign}
                  onAddLead={handleAddLead}
                />
              )}

              {state.activeView === 'kpis' && (
                <KPIsView
                  periods={state.kpiPeriods}
                  kpiPeriods={state.kpiPeriods}
                  onAddPeriod={handleAddKPIPeriod}
                  onDeletePeriod={handleDeleteKPIPeriod}
                />
              )}

              {state.activeView === 'fluxo-caixa' && (
                <FluxoCaixaView
                  transactions={state.transactions}
                  onAddTransaction={handleAddTransaction}
                  onDeleteTransaction={handleDeleteTransaction}
                />
              )}

              {state.activeView === 'maps-scraper' && (
                <MapsScraperView
                  leads={state.leads}
                  onAddLead={handleAddLead}
                  onUpdateLeadStatus={handleUpdateLeadStatus}
                  onDeleteLead={handleDeleteLead}
                />
              )}

              {state.activeView === 'profile' && (
                <ProfileView
                  userProfile={userProfile}
                  timeClockRecords={state.timeClockRecords || []}
                  onUpdateProfile={handleUpdateUserProfile}
                  onNavigateToPonto={() => setView('ponto')}
                />
              )}

              {state.activeView === 'prospection' && (
                <ProspectionView
                  demands={state.prospectionDemands || []}
                  contracts={state.prospectionContracts || []}
                  packages={state.techifyPackages || []}
                  currentUser={userProfile}
                  onAddDemand={handleAddProspectionDemand}
                  onUpdateDemand={handleUpdateProspectionDemand}
                  onDeleteDemand={handleDeleteProspectionDemand}
                  onClaimDemand={handleClaimProspectionDemand}
                  onAddContract={handleAddProspectionContract}
                  onUpdateContract={handleUpdateProspectionContract}
                  onDeleteContract={handleDeleteProspectionContract}
                  onSavePackage={handleSaveTechifyPackage}
                  onDeletePackage={handleDeleteTechifyPackage}
                  onShareInChat={handleSharePackageInChat}
                />
              )}

              {state.activeView === 'social-hub' && (
                <SocialHubView />
              )}

              {state.activeView === 'estoque' && (
                <EstoqueView
                  items={state.stockItems}
                  onAddItem={handleAddStockItem}
                  onUpdateItem={handleUpdateStockItem}
                  onDeleteItem={handleDeleteStockItem}
                />
              )}

              {state.activeView === 'kanban' && (
                <KanbanView
                  tasks={state.tasks}
                  onAddTask={handleAddTask}
                  onUpdateTask={handleUpdateTask}
                  onUpdateTaskStatus={handleUpdateTaskStatus}
                  onDeleteTask={handleDeleteTask}
                />
              )}

              {state.activeView === 'relatorios' && (
                <RelatoriosView
                  kpiPeriods={state.kpiPeriods}
                  transactions={state.transactions}
                  campaigns={state.campaigns}
                  leads={state.leads}
                  stockItems={state.stockItems}
                />
              )}

              {state.activeView === 'campanhas' && (
                <CampanhasView
                  campaigns={state.campaigns}
                  onAddCampaign={handleAddCampaign}
                  onUpdateCampaign={handleUpdateCampaign}
                  onDeleteCampaign={handleDeleteCampaign}
                />
              )}

              {state.activeView === 'marketing' && (
                <MarketingHubView
                  userProfile={userProfile}
                  marketingCampaigns={state.marketingCampaigns}
                  marketingEditorials={state.marketingEditorials}
                  marketingFunnels={state.marketingFunnels}
                  marketingEmailFlows={state.marketingEmailFlows}
                  marketingCopies={state.marketingCopies}
                  onAddCampaign={handleAddMarketingCampaign}
                  onUpdateCampaign={handleUpdateMarketingCampaign}
                  onDeleteCampaign={handleDeleteMarketingCampaign}
                  onAddEditorial={handleAddMarketingEditorial}
                  onUpdateEditorial={handleUpdateMarketingEditorial}
                  onDeleteEditorial={handleDeleteMarketingEditorial}
                  onAddFunnel={handleAddMarketingFunnel}
                  onUpdateFunnel={handleUpdateMarketingFunnel}
                  onDeleteFunnel={handleDeleteMarketingFunnel}
                  onAddEmailFlow={handleAddMarketingEmailFlow}
                  onUpdateEmailFlow={handleUpdateMarketingEmailFlow}
                  onDeleteEmailFlow={handleDeleteMarketingEmailFlow}
                  onAddCopyScript={handleAddMarketingCopyScript}
                  onUpdateCopyScript={handleUpdateMarketingCopyScript}
                  onDeleteCopyScript={handleDeleteMarketingCopyScript}
                  onClearAllMarketingData={handleClearAllMarketingData}
                  onNavigate={setView}
                />
              )}

              {state.activeView === 'agenda' && (
                <AgendaView
                  events={state.events}
                  onAddEvent={handleAddEvent}
                  onDeleteEvent={handleDeleteEvent}
                />
              )}

              {state.activeView === 'calculadora-roi' && <CalculadoraROIView />}

              {state.activeView === 'ia-consultora' && <IAConsultoraView onNavigate={setView} />}

              {state.activeView === 'designer' && (
                <DesignerHubView
                  userProfile={userProfile}
                  designProjects={state.designProjects}
                  designFolders={state.designFolders}
                  designBriefings={state.designBriefings}
                  designPackages={state.designPackages}
                  designComments={state.designComments}
                  onAddProject={handleAddDesignProject}
                  onUpdateProject={handleUpdateDesignProject}
                  onDeleteProject={handleDeleteDesignProject}
                  onAddFolder={handleAddDesignFolder}
                  onDeleteFolder={handleDeleteDesignFolder}
                  onAddBriefing={handleAddDesignBriefing}
                  onUpdateBriefing={handleUpdateDesignBriefing}
                  onDeleteBriefing={handleDeleteDesignBriefing}
                  onAddPackage={handleAddDesignPackage}
                  onUpdatePackage={handleUpdateDesignPackage}
                  onDeletePackage={handleDeleteDesignPackage}
                  onAddComment={handleAddDesignComment}
                  onDeleteComment={handleDeleteDesignComment}
                  onClearAllData={handleClearAllDesignData}
                  onNavigate={setView}
                />
              )}

              {state.activeView === 'lideranca' && (
                <PainelLiderancaView
                  userProfile={userProfile}
                  campaigns={state.campaigns}
                  leads={state.leads}
                  events={state.events}
                  socialPosts={state.socialPosts}
                  designProjects={state.designProjects}
                  marketingCampaigns={state.marketingCampaigns}
                  marketingEditorials={state.marketingEditorials}
                  marketingFunnels={state.marketingFunnels}
                  marketingEmailFlows={state.marketingEmailFlows}
                  marketingCopies={state.marketingCopies}
                  timeClockRecords={state.timeClockRecords}
                  leadershipGoals={state.leadershipGoals}
                  leadershipNotices={state.leadershipNotices}
                  onAddGoal={handleAddLeadershipGoal}
                  onUpdateGoal={handleUpdateLeadershipGoal}
                  onDeleteGoal={handleDeleteLeadershipGoal}
                  onAddNotice={handleAddLeadershipNotice}
                  onDeleteNotice={handleDeleteLeadershipNotice}
                  onNavigate={setView}
                  onOpenPunchModal={() => setShowPunchModal(true)}
                />
              )}

              {state.activeView === 'ponto' && (
                <PontoView
                  userProfile={userProfile}
                  agencyId={dataOwnerUid || userProfile?.uid || user?.uid || undefined}
                  timeClockRecords={state.timeClockRecords}
                  pontoCorrections={state.pontoCorrections}
                  employeeWorkSchedules={state.employeeWorkSchedules}
                  onPunchTimeClock={handlePunchTimeClock}
                  onOpenPunchModal={() => setShowPunchModal(true)}
                  onSaveSchedule={handleSaveEmployeeSchedule}
                  onDeleteSchedule={handleDeleteEmployeeSchedule}
                  onRequestCorrection={handleRequestPontoCorrection}
                  onDecideCorrection={handleDecidePontoCorrection}
                />
              )}

              {state.activeView === 'admin' && (
                <AdminView
                  currentUser={userProfile || effectiveProfile}
                />
              )}

              {state.activeView === 'leadspay-master' && (
                <LeadsPayMasterView
                  currentUser={userProfile || effectiveProfile}
                />
              )}

              {state.activeView === 'leadspay-companies' && (
                <LeadsPayMasterView
                  currentUser={userProfile || effectiveProfile}
                  initialTab="companies"
                />
              )}

              {state.activeView === 'chat' && (
                <EmpresaChatView
                  currentUser={userProfile}
                  userProfile={userProfile}
                  allUsers={allUsers}
                  messages={state.chatMessages || []}
                  channels={state.chatChannels || []}
                  timeClockRecords={state.timeClockRecords || []}
                  prospectionDemands={state.prospectionDemands || []}
                  prospectionContracts={state.prospectionContracts || []}
                  techifyPackages={state.techifyPackages || []}
                  onSendMessage={handleSendMessage}
                  onDeleteMessage={handleDeleteChatMessage}
                  onCreateChannel={handleCreateChatChannel}
                  onMarkChannelAsRead={handleMarkChannelAsRead}
                  focusedChannelId={pendingChatChannel?.channelId ?? null}
                  focusedDirectEmail={pendingChatChannel?.directEmail ?? null}
                  onFocusedChannelConsumed={() => setPendingChatChannel(null)}
                />
              )}

              {!KNOWN_APP_VIEWS.includes(state.activeView as string) && (
                <div className="p-8 sm:p-12 text-center space-y-3">
                  <h2 className="text-lg font-black text-white">Tela não encontrada</h2>
                  <p className="text-xs text-neutral-400 max-w-md mx-auto">
                    A tela &ldquo;{state.activeView}&rdquo; não existe ou não está disponível
                    neste painel. Volte para a visão geral para continuar.
                  </p>
                  <button
                    onClick={() => setView('dashboard')}
                    className="px-4 py-2 rounded-xl bg-white hover:bg-neutral-200 text-black font-bold text-xs cursor-pointer"
                  >
                    Voltar para a Visão geral
                  </button>
                </div>
              )}
            </>
          )}
        </main>
      </div>

      {/* Floating AI Assistant Widget — some na Consultora e no chat,
          onde cobria o campo de escrever no celular. */}
      {state.activeView !== 'ia-consultora' && state.activeView !== 'chat' && (
        <AIAssistantWidget onOpen={() => setView('ia-consultora')} />
      )}

      {/* Secure Time Clock Modal (Bater Ponto Seguro) */}
      <SecureTimeClockModal
        isOpen={showPunchModal}
        onClose={() => setShowPunchModal(false)}
        userProfile={userProfile}
        agencyId={dataOwnerUid || userProfile?.uid || user?.uid || undefined}
        timeClockRecords={state.timeClockRecords}
        employeeWorkSchedules={state.employeeWorkSchedules}
        onPunchTimeClock={handlePunchTimeClock}
        onOpenScheduleSettings={() => {
          setShowPunchModal(false);
          setView('ponto');
        }}
      />

      {/* Technical Documentation Modal */}
      {showDocsModal && <TechnicalDocsModal onClose={() => setShowDocsModal(false)} />}

      {/* Auth Modal for Login and Signup */}
      <AuthModal
        isOpen={showAuthModal}
        onClose={() => setShowAuthModal(false)}
        initialMode={authModalMode}
        onSuccess={() => setView('dashboard')}
      />

      {/* 14-Day Trial Paywall Overlay */}
      <TrialPaywallOverlay
        userProfile={userProfile}
        isOpen={showUpgradeModal}
        isForceLocked={isTrialExpired}
        onClose={() => setShowUpgradeModal(false)}
        onPlanActivated={(newPlan) => {
          if (userProfile) {
            setUserProfile({ ...userProfile, plan: newPlan, status: 'active' });
          }
        }}
      />

      {/* Firebase Email Verification Guard */}
      {user && !user.emailVerified && !user.providerData.some((p) => p.providerId === 'google.com') && (
        <EmailVerificationGuard
          user={user}
          onVerificationSuccess={() => {
            if (auth.currentUser) {
              setUser({ ...auth.currentUser });
            }
          }}
        />
      )}
    </div>
  );
}
