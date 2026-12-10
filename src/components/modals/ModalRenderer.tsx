import React, { useState, useEffect, useRef, Suspense } from 'react';
import { useModalStore, ModalType } from '@/store/useModalStore';
import { useAppStore } from '@/store/useAppStore';
import { RunSystemAction, LogEntry } from '@/types';
import { safeStorage } from '@/utils/safeStorage';
import { CURRENT_APP_VERSION } from '@/services/gitHubUpdaterService';
import ModalWrapper from './ModalWrapper';
import LazyFallback from '@/components/LazyFallback';
import { ModalMinimizedDock } from './ModalMinimizedDock';
import { QuickModalLauncher } from './QuickModalLauncher';
import { ModalErrorBoundary } from './ModalErrorBoundary';

// Lazy loaded shell & help modals
const AiAssistantModal = React.lazy(() => import('./shell/AiAssistantModal'));
const StartupChoiceModal = React.lazy(() => import('./shell/StartupChoiceModal'));
const LicenseAgreementModal = React.lazy(() => import('./shell/LicenseAgreementModal'));
const HelpDetailModal = React.lazy(() => import('./shell/HelpDetailModal'));
const GitHubUpdateModal = React.lazy(() => import('./shell/GitHubUpdateModal'));
const WizardGuideModal = React.lazy(() => import('./shell/WizardGuideModal'));

interface ModalRendererProps {
  runSystemAction: RunSystemAction;
  runOnSystem: any;
  addLog: (msg: string, type?: LogEntry['type']) => void;
  logs: LogEntry[];
  editionId: string | null;
  hasPowerShell: boolean | null;
}

const ModalRenderer: React.FC<ModalRendererProps> = ({ 
  runSystemAction, 
  runOnSystem,
  addLog,
  logs, 
  editionId, 
  hasPowerShell 
}) => {
  const { 
    activeModal, 
    closeModal, 
    modalData, 
    minimizedModals, 
    modalDataMap, 
    minimizeModal, 
    closeSpecificModal 
  } = useModalStore();
  const { lang, targetDrive } = useAppStore();
  const [isQuickLauncherOpen, setIsQuickLauncherOpen] = useState(false);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      // Ctrl+Shift+P or Cmd+Shift+P to toggle Quick Modal Launcher
      if ((e.ctrlKey || e.metaKey) && e.shiftKey && e.key.toLowerCase() === 'p') {
        e.preventDefault();
        setIsQuickLauncherOpen(prev => !prev);
      }
    };

    const handleCustomTrigger = () => {
      setIsQuickLauncherOpen(true);
    };

    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('open-quick-modal-launcher', handleCustomTrigger);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('open-quick-modal-launcher', handleCustomTrigger);
    };
  }, []);

  useEffect(() => {
    if (activeModal) {
      addLog(`[MODAL] OPENED: ${activeModal}`, 'info');
    }
  }, [activeModal, addLog]);

  const prevModalRef = useRef<ModalType | null>(null);
  useEffect(() => {
    if (prevModalRef.current && !activeModal && !minimizedModals.includes(prevModalRef.current)) {
       addLog(`[MODAL] CLOSED: ${prevModalRef.current}`, 'info');
    }
    prevModalRef.current = activeModal;
  }, [activeModal, minimizedModals, addLog]);

  const getWrappedRunSystemAction = (type: ModalType) => {
    return async (action: string, payload?: any, description?: string, silence?: boolean, isHighRisk?: boolean) => {
      const modalPrefix = `[MODAL:${type}] `;
      const desc = description ? `${modalPrefix}${description}` : undefined;
      return runSystemAction(action, payload, desc, silence, isHighRisk);
    };
  };

  const getWrappedRunOnSystem = (type: ModalType) => {
    return async (cmds: any[], silence?: boolean, needsReboot?: boolean, description?: string, isHighRisk?: boolean) => {
      const modalPrefix = `[MODAL:${type}] `;
      const desc = description ? `${modalPrefix}${description}` : undefined;
      return runOnSystem(cmds, silence, needsReboot, desc, isHighRisk);
    };
  };

  // List of modal types that support minimization
  const minimizableModalTypes: ModalType[] = ['AI_ASSISTANT'];

  // Collect all modals that should be currently mounted
  const modalsToRender: { type: ModalType; isMinimized: boolean }[] = [];
  if (activeModal) {
    modalsToRender.push({ type: activeModal, isMinimized: false });
  }
  minimizedModals.forEach((m) => {
    if (activeModal !== m) {
      modalsToRender.push({ type: m, isMinimized: true });
    }
  });

  return (
    <>
      {/* Minimized Modals Floating Dock */}
      <ModalMinimizedDock lang={lang} />

      {/* Global Quick Modal Launcher (Spotlight / Run dialog) */}
      <QuickModalLauncher 
        isOpen={isQuickLauncherOpen} 
        onClose={() => setIsQuickLauncherOpen(false)} 
        lang={lang} 
      />

      {modalsToRender.length > 0 && (
        <Suspense fallback={<div className="fixed inset-0 z-[9999] flex items-center justify-center bg-slate-950/60 backdrop-blur-md animate-in fade-in"><LazyFallback isModal={true} message={lang === 'KO' ? '기능 위저드 모듈 로딩 중...' : 'Loading Modal Module...'} /></div>}>
          {modalsToRender.map(({ type, isMinimized }) => {
            const data = modalDataMap[type] || (type === activeModal ? modalData : null);
            const handleClose = () => closeSpecificModal(type);
            const handleMinimize = minimizableModalTypes.includes(type) ? () => minimizeModal(type) : undefined;
            
            const wrappedRunSystemAction = getWrappedRunSystemAction(type);
            const wrappedRunOnSystem = getWrappedRunOnSystem(type);

            const specificCommonProps = {
              isOpen: true,
              onClose: handleClose,
              lang,
              targetDrive,
              runSystemAction: wrappedRunSystemAction,
              runOnSystem: wrappedRunOnSystem,
              addLog,
            };

            return (
              <ModalErrorBoundary key={type} modalName={type} onClose={handleClose} lang={lang}>
            {type === 'AI_ASSISTANT' && (
              <ModalWrapper isOpen={true} onClose={handleClose} onMinimize={handleMinimize} isMinimized={isMinimized} type="sidebar">
                <AiAssistantModal {...specificCommonProps} logs={logs} editionId={editionId} />
              </ModalWrapper>
            )}
            {type === 'STARTUP_CHOICE' && (
              <ModalWrapper isOpen={true} onClose={handleClose} onMinimize={handleMinimize} isMinimized={isMinimized} type="center" maxWidth="max-w-md">
                <StartupChoiceModal 
                  isOpen={true} 
                  onChoice={(mode) => {
                    if (data?.onSelect) data.onSelect(mode);
                    handleClose();
                  }} 
                  lang={lang} 
                  runOnSystem={wrappedRunOnSystem}
                  addLog={addLog}
                />
              </ModalWrapper>
            )}
            {type === 'LICENSE_AGREEMENT' && (
              <ModalWrapper isOpen={true} onClose={handleClose} onMinimize={handleMinimize} isMinimized={isMinimized} type="center" maxWidth="max-w-md">
                <LicenseAgreementModal 
                  isOpen={true}
                  lang={lang}
                  onClose={handleClose}
                />
              </ModalWrapper>
            )}
            {type === 'HELP_DETAIL' && (
              <ModalWrapper isOpen={true} onClose={handleClose} onMinimize={handleMinimize} isMinimized={isMinimized} type="center">
                <HelpDetailModal 
                  isOpen={true}
                  onClose={handleClose}
                  helpKey={data?.helpKey || (data?.topicKey === 'extra' || data?.topicKey === 'repair' ? 'masterRepair' : data?.topicKey) || ''}
                  lang={lang}
                  overrideTitle={data?.overrideTitle}
                  overrideDesc={data?.overrideDesc}
                />
              </ModalWrapper>
            )}
            {type === 'GITHUB_UPDATE' && (
              <ModalWrapper isOpen={true} onClose={handleClose} onMinimize={handleMinimize} isMinimized={isMinimized} type="center" maxWidth="max-w-2xl">
                <GitHubUpdateModal 
                  isOpen={true}
                  onClose={handleClose}
                  lang={lang}
                  releaseInfo={data?.releaseInfo}
                  currentVersion={data?.currentVersion || CURRENT_APP_VERSION}
                  latestVersion={data?.latestVersion || CURRENT_APP_VERSION}
                />
              </ModalWrapper>
            )}
            {type === 'WIZARD_GUIDE' && (
              <ModalWrapper isOpen={true} onClose={handleClose} onMinimize={handleMinimize} isMinimized={isMinimized} type="center" maxWidth="max-w-3xl">
                <WizardGuideModal
                  isOpen={true}
                  onClose={handleClose}
                  lang={lang}
                  issue={data?.issue || null}
                  relatedIssues={data?.relatedIssues || []}
                  onExecuteBuiltinFix={data?.onExecuteBuiltinFix}
                />
              </ModalWrapper>
            )}
          </ModalErrorBoundary>
        );
          })}
        </Suspense>
      )}
    </>
  );
};

export default ModalRenderer;
