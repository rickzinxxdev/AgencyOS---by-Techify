export type ViewType =
  | 'landing'
  | 'trial-signup'
  | 'dashboard'
  | 'lideranca'
  | 'ponto'
  | 'chat'
  | 'profile'
  | 'marketing'
  | 'prospection'
  | 'designer'
  | 'kpis'
  | 'fluxo-caixa'
  | 'campanhas'
  | 'agenda'
  | 'maps-scraper'
  | 'social-hub'
  | 'estoque'
  | 'kanban'
  | 'relatorios'
  | 'calculadora-roi'
  | 'ia-consultora'
  | 'admin'
  | 'leadspay-master'
  | 'leadspay-companies'
  | 'technical-docs'
  | 'empresas';

export type ViewMode = ViewType;

export interface UserProfile {
  uid?: string;
  name: string;
  email: string;
  agencyName?: string;
  avatarUrl?: string;
  phone?: string;
  whatsapp?: string;
  instagram?: string;
  bio?: string;
  department?: 'marketing' | 'design' | 'prospeccao' | 'trafego' | 'gestao' | 'suporte' | 'desenvolvimento' | string;
  role?: string;
  leadershipRole?: 'lider_geral' | 'lider_marketing' | 'lider_prospeccao' | 'lider_design' | 'membro';
  workStatus?: 'online' | 'busy' | 'lunch' | 'away' | 'offline';
  customStatus?: string;
  userType?: 'employee' | 'client';
  agencyOwnerUid?: string;
  plan: 'Starter' | 'Pro' | 'Agency' | 'Trial Gratuito' | 'Gratuito / Equipe';
  status: 'active' | 'Trial Expirado' | 'cancelled' | 'blocked';
  createdAt: string;
  allowedModules?: ViewType[];
  tempPasswordHint?: string;
}

export interface OrganizationState {
  agencyName: string;
  plan: string;
  trialDaysRemaining: number;
  trialActive: boolean;
  licenseKey: string;
}

export interface KPIPeriod {
  id: string;
  monthYear: string; // e.g. "08/2026"
  mrr: number;
  arr: number;
  ltv: number;
  cac: number;
  churnRate: number;
  activeClients: number;
}

export interface CashTransaction {
  id: string;
  type: 'Entrada' | 'Saída';
  category: string;
  description: string;
  amount: number;
  date: string;
}

export interface AdCampaign {
  id: string;
  name: string;
  platform: 'Meta Ads' | 'Google Ads' | 'TikTok Ads' | 'LinkedIn Ads' | 'Facebook Ads' | 'Outro';
  spend: number;
  revenue: number;
  clicks: number;
  conversions: number;
  roas: number;
  /** Leads gerados, quando registrados separadamente de `conversions`. */
  leads?: number;
  status: 'Ativa' | 'Pausada' | 'Finalizada';
}

export interface AgendaEvent {
  id: string;
  title: string;
  date: string;
  time: string;
  client: string;
  type: 'Apresentação' | 'Alinhamento' | 'Fechamento' | 'Reunião' | 'Entrega' | 'Outro';
  meetUrl?: string;
  status?: string;
  description?: string;
  googleEventId?: string;
  syncWithGoogle?: boolean;
  htmlLink?: string;
}

export type CalendarEvent = AgendaEvent;

export interface SocialPost {
  id: string;
  platform: 'Instagram' | 'LinkedIn' | 'Facebook' | 'TikTok';
  client: string;
  content: string;
  scheduledDate: string;
  scheduledTime: string;
  status: 'Agendado' | 'Publicado' | 'Rascunho';
}

export type LeadStatus = 'novo' | 'contatado' | 'qualificado' | 'proposta' | 'fechado' | 'perdido';

export interface CRMLead {
  id: string;
  name: string;
  city: string;
  category: string;
  phone: string;
  email: string;
  website: string | null;
  hasWebsite?: boolean;
  instagram: string;
  instagramExists?: boolean;
  rating: number;
  reviewsCount?: number;
  verified?: boolean;
  qualification?: 'Alta Qualificação' | 'Média Qualificação' | 'Em Qualificação' | string;
  qualificationScore?: number;
  status: LeadStatus;
  source?: string;
  address?: string;
  assignedLeader?: string; // e.g. "Líder de Prospecção", "Líder Geral", "SDR"
}

export interface StockItem {
  id: string;
  name: string;
  category: string;
  quantity: number;
  minQuantity: number;
  unitPrice: number;
  status: 'Ativo' | 'Estoque Baixo' | 'Esgotado';
}

export interface KanbanTask {
  id: string;
  title: string;
  client: string;
  description: string;
  status: 'Backlog' | 'Em Andamento' | 'Revisão' | 'Concluído';
  priority: 'Baixa' | 'Média' | 'Alta';
  assignedLeader?: string; // e.g. "Líder Geral", "Líder de Marketing", "Líder de Prospecção", "Líder de Design"
}

export interface SystemUpdate {
  id: string;
  title: string;
  description: string;
  type: 'Novidade' | 'Melhoria' | 'Correção';
  version: string;
  date: string;
  hidden?: boolean;
}

export interface SubscriptionPlan {
  id: string;
  name: string;
  code: 'Starter' | 'Pro' | 'Agency';
  price: number;
  period: string;
  isPopular?: boolean;
  paymentLink?: string;
}

export interface AdminUserRecord {
  id: string;
  email: string;
  plan: 'Trial Gratuito' | 'Starter' | 'Pro' | 'Agency';
  status: 'Ativo' | 'Trial Expirado' | 'Cancelado' | 'Bloqueado';
  trialExpiration: string;
  createdAt: string;
  notes: string;
}

export interface AIChatMessage {
  id: string;
  sender: 'user' | 'bot';
  text: string;
  timestamp: string;
}

export type DesignStatus =
  | 'briefing'
  | 'producao'
  | 'revisao'
  | 'aprovado'
  | 'ajustes'
  | 'entregue';

export type DesignChannel =
  | 'Instagram Feed'
  | 'Instagram Stories'
  | 'Carrossel'
  | 'Meta Ads'
  | 'Google Display'
  | 'Banner Web'
  | 'Identidade Visual'
  | 'Impresso'
  | 'Outro';

export type DesignCategory =
  | 'Empresa / Cliente'
  | 'Instagram'
  | 'Anúncios / Tráfego'
  | 'Pessoal / Agência'
  | 'Branding'
  | 'Eventos'
  | 'Outros';

export interface DesignProject {
  id: string;
  title: string;
  clientName: string;
  folderId?: string;
  folderName?: string;
  category: DesignCategory;
  channel: DesignChannel;
  status: DesignStatus;
  assignedTo: string; // e.g. "Vitória", "Lucas", "Designer"
  assignedEmail?: string;
  createdBy: string; // e.g. "Executivo Marcos"
  createdEmail?: string;
  briefing: string;
  copyText: string; // Legenda / Texto / Copy
  hashtags?: string;
  imageUrl?: string;
  images?: string[]; // Array of images for multi-image / carousel posts
  version: number;
  deadline?: string;
  dimensions?: string; // e.g. "1080x1350 (4:5)"
  packageId?: string;
  packageName?: string;
  reviewFeedback?: string;
  reviewedBy?: string;
  reviewedAt?: string;
  approved: boolean;
  commentsCount?: number;
  postStatus?: 'nao_postado' | 'agendado' | 'postado' | 'enviado';
  postedAt?: string;
  postedBy?: string;
  postPlatforms?: string[];
  scheduledPostDate?: string;
  scheduledPostTime?: string;
  createdAt: string;
  updatedAt?: string;
}

export interface DesignComment {
  id: string;
  projectId: string;
  authorName: string;
  authorEmail: string;
  authorRole: 'designer' | 'lider' | 'executivo' | 'admin';
  text: string;
  attachmentUrl?: string;
  timestamp: string;
}

export interface DesignFolder {
  id: string;
  name: string;
  clientName: string;
  category: DesignCategory;
  color: string;
  icon?: string;
  designsCount?: number;
  createdAt?: string;
}

export interface DesignBriefingDemand {
  id: string;
  title: string;
  clientName: string;
  executiveName: string;
  executiveEmail: string;
  assignedTo?: string; // Nome da pessoa responsável por pegar/executar a demanda
  assignedEmail?: string;
  priority: 'Baixa' | 'Média' | 'Alta' | 'Urgente';
  channel: DesignChannel;
  description: string;
  referencesUrl?: string;
  referenceLinks?: string[]; // Links (Behance, Pinterest, Drive, Figma, Canva, Web)
  referenceImages?: string[]; // Exemplos de imagens anexadas (URLs ou Base64)
  instagramProfiles?: string[]; // Perfis do Instagram (ex: @empresa ou URL)
  instagramPosts?: string[]; // Links de posts específicos do Instagram para referência
  deadline: string;
  status: 'Pendente' | 'Assumido' | 'Concluído';
  claimedBy?: string;
  claimedAt?: string;
  createdAt: string;
}

export interface DesignPackage {
  id: string;
  packageName: string;
  clientName: string;
  itemsCount: number;
  deliveredCount: number;
  driveLink?: string;
  figmaLink?: string;
  zipLink?: string;
  status: 'Em Produção' | 'Pronto para Entrega' | 'Entregue' | 'Aprovado pelo Cliente';
  notes?: string;
  deliveryDate: string;
  createdAt: string;
}

export interface MarketingCampaign {
  id: string;
  title: string;
  clientName: string;
  type: 'Lançamento' | 'Inbound' | 'Outbound' | 'Branding' | 'Perpétuo' | 'Tráfego Direto';
  channel: 'Multi-Canal' | 'Meta Ads' | 'Google Ads' | 'Email + CRM' | 'Orgânico / SEO' | 'TikTok Ads';
  budget: number;
  spent: number;
  revenue: number;
  leadsGoal: number;
  leadsGenerated: number;
  status: 'Planejamento' | 'Ativa' | 'Em Otimização' | 'Pausada' | 'Concluída';
  startDate: string;
  endDate?: string;
  responsible: string;
  notes?: string;
}

export interface MarketingEditorialItem {
  id: string;
  title: string;
  clientName: string;
  channel: 'Instagram' | 'LinkedIn' | 'Blog / SEO' | 'YouTube' | 'TikTok' | 'Email Newsletter';
  contentType: 'Carrossel' | 'Reels / Shorts' | 'Artigo Longo' | 'Vídeo VSL' | 'Post Estático' | 'Infográfico';
  persona: string;
  funnelStage: 'Topo (Atração)' | 'Meio (Nutrição)' | 'Fundo (Conversão)';
  status: 'Ideia' | 'Em Redação' | 'Design / Revisão' | 'Agendado' | 'Publicado';
  publishDate: string;
  author: string;
  copyOutline?: string;
}

export interface MarketingFunnel {
  id: string;
  name: string;
  clientName: string;
  trafficSource: string;
  visitors: number;
  leads: number;
  mqls: number;
  sqls: number;
  sales: number;
  averageTicket: number;
  status: 'Ativo' | 'Testando' | 'Pausado';
  createdAt: string;
}

export interface MarketingEmailFlow {
  id: string;
  name: string;
  clientName: string;
  triggerEvent: string;
  stepsCount: number;
  subscribersCount: number;
  openRate: number;
  clickRate: number;
  conversionRate: number;
  status: 'Ativo' | 'Rascunho' | 'Pausado';
  createdAt: string;
}

export interface MarketingCopyScript {
  id: string;
  title: string;
  clientName: string;
  category: 'Gancho / Hook' | 'Headline Matadora' | 'Script de VSL' | 'Email de Vendas' | 'Anúncio Meta' | 'Página de Captura';
  targetAudience: string;
  hookText: string;
  bodyText: string;
  ctaText: string;
  rating?: number;
  createdAt: string;
}

export type TimeClockType = 'entry' | 'lunch_start' | 'lunch_end' | 'exit' | 'extra_start' | 'extra_end';

export interface EmployeeWorkSchedule {
  id: string;
  userId?: string;
  agencyId?: string; // conta/agência dona da escala (isolamento)
  companyId?: string; // empresa do funcionário, quando houver
  userEmail: string;
  userName: string;
  userRole: string;
  leadershipRole?: string;
  entryTime: string; // e.g. "08:00"
  lunchStartTime: string; // e.g. "12:00"
  lunchEndTime: string; // e.g. "13:00"
  exitTime: string; // e.g. "17:00"
  toleranceMinutes: number; // e.g. 15
  strictEnforcement: boolean; // if true, blocks punches outside allowed window
  minIntervalMinutes: number; // minimum minutes between punches (e.g. 5)
  workDays: ('seg' | 'ter' | 'qua' | 'qui' | 'sex' | 'sab' | 'dom')[];
  allowOvertime: boolean;
  notes?: string;
  updatedAt?: string;
}

export interface TimeClockRecord {
  id: string;
  userId: string;
  userEmail: string;
  userName: string;
  userRole?: string;
  leadershipRole?: string;
  type: TimeClockType;
  typeLabel: string;
  timestamp: string; // ISO string
  date: string; // YYYY-MM-DD
  time: string; // HH:mm:ss
  status: 'regular' | 'late' | 'overtime' | 'early_departure';
  scheduledTime?: string; // Expected time based on schedule
  timeDifferenceMinutes?: number; // Diff from scheduled time
  location?: {
    latitude: number;
    longitude: number;
    accuracy?: number;
    city?: string;
    state?: string;
    mockDetected?: boolean;
  };
  deviceInfo?: string;
  securityHash: string;
  notes?: string;
  photoUrl?: string;
  createdAt?: string;
  isManuallyEdited?: boolean;
  editedBy?: string;
  editedAt?: string;
  editReason?: string;
  // Ponto enxuto (15/12/2026): batida imutável, sem foto/rosto guardado.
  agencyId?: string;
  companyId?: string;
  metodo?: 'pin' | 'biometria-aparelho' | 'qr-local' | 'login' | 'correcao-aprovada';
  fonteHora?: 'servidor' | 'aparelho-pendente' | 'gestor';
  protocolo?: string; // comprovante devolvido pelo servidor
  correcaoDe?: string; // id da batida original, quando é correção aprovada
}

/** Solicitação de correção de ponto: funcionário pede, gestor aprova. */
export interface PontoCorrectionRequest {
  id: string;
  userId: string;
  userEmail: string;
  userName: string;
  agencyId?: string;
  companyId?: string;
  type: TimeClockType;
  requestedTimestamp: string; // ISO do horário que deveria constar
  originalRecordId?: string;
  reason: string;
  status: 'pendente' | 'aprovada' | 'recusada';
  decidedBy?: string;
  decidedAt?: string;
  createdAt: string;
}

export interface LeadershipGoal {
  id: string;
  targetRole: 'lider_geral' | 'lider_marketing' | 'lider_prospeccao' | 'lider_design' | 'todos';
  title: string;
  metricType: 'leads' | 'revenue' | 'roas' | 'meetings' | 'posts' | 'designs' | 'calls';
  targetValue: number;
  currentValue: number;
  unit: string;
  period: string;
  dueDate: string;
  status: 'em_andamento' | 'atingida' | 'atrasada';
  updatedAt?: string;
}

export interface LeadershipNotice {
  id: string;
  authorName: string;
  authorRole: string;
  targetAudience: 'todos' | 'marketing' | 'prospeccao' | 'design';
  title: string;
  content: string;
  priority: 'alta' | 'normal' | 'urgente';
  date: string;
  likes?: number;
}

export interface ProspectionDemandNote {
  id: string;
  author: string;
  authorEmail?: string;
  text: string;
  date: string;
}

export type ProspectionDemandStatus =
  | 'Pendente'
  | 'Assumida'
  | 'Em Abordagem'
  | 'Reunião Agendada'
  | 'Contrato Fechado'
  | 'Desqualificado';

export interface ProspectionDemand {
  id: string;
  title: string;
  companyName: string;
  instagram: string;
  segment: string;
  city: string;
  phone?: string;
  targetPackages: string[]; // Pacotes ou serviços que a Techify vende indicados para a abordagem
  approachBriefing: string; // Instruções / dores / roteiro de abordagem
  priority: 'Baixa' | 'Média' | 'Alta' | 'Urgente';
  deadline?: string;
  createdBy: string;
  createdEmail?: string;
  createdAt: string;
  status: ProspectionDemandStatus;
  assignedTo?: string; // Nome do colaborador que pegou
  assignedEmail?: string; // Email do colaborador
  assignedRole?: string; // Cargo do colaborador (ex: SDR, Closer, Prospecção)
  claimedAt?: string;
  historyNotes?: ProspectionDemandNote[];
}

export type ProspectionContractStatus =
  | 'contatado'
  | 'em_analise'
  | 'fazer_reuniao'
  | 'proposta_enviada'
  | 'contrato_fechado'
  | 'onboarding_iniciado';

export interface ProspectionClosedContract {
  id: string;
  clientName: string;
  instagram: string;
  contactPerson?: string;
  phone?: string;
  email?: string;
  segment: string;
  city: string;
  contractType: 'Pacote Completo' | 'Serviço Individual';
  packageName?: string; // Ex: 'Techify Scale 360', 'Techify Tráfego & Performance'
  individualService?: string; // Ex: 'Gestão de Tráfego Pago', 'Criação de Landing Page'
  customPackageDetails?: string;
  dealValue: number; // Valor em R$
  recurringType: 'Mensal Recorrente (MRR)' | 'Pontual / Projeto Único' | 'Trimestral' | 'Semestral' | 'Anual';
  paymentMethod?: string;
  signedDate: string;
  startDate?: string;
  closingEmployeeName: string; // Nome do funcionário da prospecção
  closingEmployeeEmail: string; // Email do funcionário
  closingEmployeeRole?: string; // Cargo (ex: Closer, SDR)
  status: ProspectionContractStatus;
  meetingDate?: string;
  meetingTime?: string;
  meetingLink?: string;
  meetingNotes?: string;
  contractImageUrl?: string; // Imagem / Comprovante / Print do contrato
  images?: string[]; // Imagens adicionais
  notes?: string;
  demandId?: string;
  leadId?: string;
  createdAt: string;
  updatedAt?: string;
}

export interface TechifyPackageOption {
  id: string;
  name: string;
  category: 'pacote' | 'servico';
  description: string;
  features: string[];
  suggestedPrice: number;
  priceType: 'Mensal Recorrente (MRR)' | 'Pontual / Projeto Único';
  badge: string;
  popular?: boolean;
}

export interface AgencySharePayload {
  type: 'prospection_demand' | 'contract' | 'lead' | 'task' | 'package' | 'campaign' | 'link';
  title: string;
  subtitle?: string;
  value?: string;
  statusBadge?: string;
  targetView?: ViewType;
  linkUrl?: string;
  metaData?: Record<string, any>;
}

export interface ChatMessage {
  id: string;
  channelId: string; // Direct: "dm_user1_user2" or Group ID: "grp_general", "grp_mkt_design", etc.
  senderUid: string;
  senderName: string;
  senderEmail: string;
  senderAvatar?: string;
  senderRole?: string;
  senderDepartment?: string;
  recipientEmail?: string; // For 1-on-1 direct message
  text: string;
  type: 'text' | 'image' | 'video' | 'file' | 'audio' | 'agency_share' | 'system';
  fileUrl?: string;
  fileName?: string;
  fileSize?: string;
  fileType?: string;
  agencyShareData?: AgencySharePayload;
  readBy?: {
    [emailOrUid: string]: {
      readAt: string;
      userName?: string;
    };
  };
  isDeleted?: boolean;
  createdAt: string;
}

export interface ChatChannel {
  id: string;
  name: string;
  description?: string;
  type: 'direct' | 'department' | 'custom_group';
  department?: string; // e.g. 'marketing', 'design', 'prospeccao', 'trafego', 'geral'
  members: string[]; // List of user emails or UIDs
  memberNames?: Record<string, string>;
  memberAvatars?: Record<string, string>;
  icon?: string;
  createdBy?: string;
  createdAt: string;
  lastMessageText?: string;
  lastMessageTime?: string;
  lastMessageSender?: string;
  lastMessageType?: string;
  unreadCount?: number;
}

// Item de notificação do sininho: uma mensagem de chat não lida, de outra
// pessoa. O sininho abre o chat direto nesse canal (channelId).
export interface ChatNotificationItem {
  id: string;
  channelId: string;
  senderUid: string;
  senderName: string;
  senderEmail: string;
  text: string;
  createdAt: string;
}

export interface AppState {
  activeView: ViewType;
  organization: OrganizationState;
  kpiPeriods: KPIPeriod[];
  transactions: CashTransaction[];
  campaigns: AdCampaign[];
  leads: CRMLead[];
  tasks: KanbanTask[];
  stockItems: StockItem[];
  events: AgendaEvent[];
  socialPosts: SocialPost[];
  designProjects?: DesignProject[];
  designFolders?: DesignFolder[];
  designBriefings?: DesignBriefingDemand[];
  designPackages?: DesignPackage[];
  designComments?: DesignComment[];
  marketingCampaigns?: MarketingCampaign[];
  marketingEditorials?: MarketingEditorialItem[];
  marketingFunnels?: MarketingFunnel[];
  marketingEmailFlows?: MarketingEmailFlow[];
  marketingCopies?: MarketingCopyScript[];
  timeClockRecords?: TimeClockRecord[];
  pontoCorrections?: PontoCorrectionRequest[];
  employeeWorkSchedules?: EmployeeWorkSchedule[];
  leadershipGoals?: LeadershipGoal[];
  leadershipNotices?: LeadershipNotice[];
  prospectionDemands?: ProspectionDemand[];
  prospectionContracts?: ProspectionClosedContract[];
  techifyPackages?: TechifyPackageOption[];
  chatMessages?: ChatMessage[];
  chatChannels?: ChatChannel[];
}
