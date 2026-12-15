import React from 'react';
import { Lock, Sparkles } from 'lucide-react';
import { FirestoreUserProfile } from '../lib/firebase';

interface TrialPaywallOverlayProps {
  userProfile: FirestoreUserProfile | null;
  isOpen: boolean;
  isForceLocked?: boolean;
  onClose: () => void;
  onPlanActivated?: (newPlan: 'Starter' | 'Pro' | 'Agency') => void;
}

/**
 * Paywall honesto: nenhum plano é ativado aqui.
 * Ativação só acontece com pagamento confirmado pela LeadsPay (webhook
 * assinado no servidor). Enquanto a cobrança não estiver ligada, a tela
 * diz isso com todas as letras e não simula gateway nenhum.
 */
export const TrialPaywallOverlay: React.FC<TrialPaywallOverlayProps> = ({
  isOpen,
  isForceLocked = false,
  onClose,
}) => {
  if (!isOpen && !isForceLocked) return null;

  return (
    <div className="fixed inset-0 z-50 bg-black/90 backdrop-blur-xl flex items-center justify-center p-4 overflow-y-auto">
      <div className="w-full max-w-lg bg-[#0c0e16] border border-[#1b2030] rounded-3xl p-6 sm:p-10 shadow-2xl relative my-8 space-y-6 text-center">
        {!isForceLocked && (
          <button
            onClick={onClose}
            className="absolute top-6 right-6 text-neutral-400 hover:text-white text-sm font-bold bg-neutral-900 px-3 py-1.5 rounded-xl border border-neutral-700 transition-colors cursor-pointer"
          >
            Fechar
          </button>
        )}
        <div className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full bg-[#0D1834] border border-[#243560] text-blue-200 text-xs font-extrabold uppercase tracking-wider">
          {isForceLocked ? <Lock className="w-4 h-4" /> : <Sparkles className="w-4 h-4" />}
          {isForceLocked ? 'Período de teste encerrado' : 'Planos AgencyOS'}
        </div>
        <h2 className="text-2xl sm:text-3xl font-black text-white tracking-tight">
          Assinatura em breve
        </h2>
        <p className="text-sm text-neutral-400 leading-relaxed">
          A cobrança dos planos ainda está sendo ligada pela LeadsPay. Nenhum plano é
          ativado nesta tela e nenhum pagamento é simulado. Seus dados e documentos
          continuam salvos na plataforma. Fale com a agência para continuar usando
          ou para ativar seu plano quando a cobrança abrir.
        </p>
        {!isForceLocked && (
          <button
            onClick={onClose}
            className="w-full py-3 rounded-xl font-extrabold text-sm text-white bg-gradient-to-r from-blue-500 to-blue-700 hover:from-blue-400 hover:to-blue-600 transition-all cursor-pointer"
          >
            Entendi, voltar
          </button>
        )}
      </div>
    </div>
  );
};
