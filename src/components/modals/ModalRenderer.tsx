import React, { useState, useEffect, useRef, Suspense } from 'react';
import { useModalStore, ModalType } from '@/store/useModalStore';
import { useAppStore } from '@/store/useAppStore';
import { RunSystemAction, LogEntry } from '@/types';
import { CURRENT_APP_VERSION } from '@/services/gitHubUpdaterService';
import ModalWrapper from './ModalWrapper';
import LazyFallback from '@/components/LazyFallback';
import { QuickModalLauncher } from './QuickModalLauncher';
import { ModalErrorBoundary } from './ModalErrorBoundary';

// Lazy loaded shell & help modals
const HelpDetailModal = React.lazy(() => import('./shell/HelpDetailModal'));
const GitHubUpdateModal = React.lazy(() => import('./shell/GitHubUpdateModal'));
const WizardGuideModal = React.lazy(() => import('./shell/WizardGuideModal'));
const RebootGuidanceModal = React.lazy(() => import('./shell/RebootGuidanceModal'));

interface ModalRendererProps {
  runSystemAction: RunSystemAction;
  runOnSystem: any;
  addLog: (msg: string, type?: LogEntry['type']) => void;
  logs: LogEntry[];
  editionId: string | null;
  hasPowerShell: boolean | null;
}

const ModalRenderer: React.FC<ModalRendererProps> = ({ addLog }) => {
  const { activeModal, closeModal, modalData } = useModalStore();
  const { lang, activeTaskLock } = useAppStore();
  const [isQuickLauncherOpen, setIsQuickLauncherOpen] = useState(false);

  useEffect(() => {
    if (activeTaskLock) {
      setIsQuickLauncherOpen(false);
    }
  }, [activeTaskLock]);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      // Ctrl+Shift+P or Cmd+Shift+P to toggle Quick Modal Launcher (disabled during active task lock)
      if ((e.ctrlKey || e.metaKey) && e.shiftKey && e.key.toLowerCase() === 'p') {
        e.preventDefault();
        if (useAppStore.getState().activeTaskLock) return;
        setIsQuickLauncherOpen((prev) => !prev);
      }
    };

    const handleCustomTrigger = () => {
      if (useAppStore.getState().activeTaskLock) return;
      setIsQuickLauncherOpen(true);
    };

    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('open-quick-modal-launcher', handleCustomTrigger);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('open-quick-modal-launcher', handleCustomTrigger);
    };
  }, []);

  const prevModalRef = useRef<ModalType | null>(null);
  useEffect(() => {
    if (activeModal) {
      addLog(`[MODAL] OPENED: ${activeModal}`, 'info');
    } else if (prevModalRef.current) {
      addLog(`[MODAL] CLOSED: ${prevModalRef.current}`, 'info');
    }
    prevModalRef.current = activeModal;
  }, [activeModal, addLog]);

  return (
    <>
      <QuickModalLauncher
        isOpen={isQuickLauncherOpen}
        onClose={() => setIsQuickLauncherOpen(false)}
        lang={lang}
      />

      {activeModal && (
        <Suspense
          fallback={
            <div className="fixed inset-0 z-[9999] flex items-center justify-center bg-slate-950/60 backdrop-blur-md animate-in fade-in">
              <LazyFallback
                isModal={true}
                message={lang === 'KO' ? '기능 위저드 모듈 로딩 중...' : 'Loading Modal Module...'}
              />
            </div>
          }
        >
          <ModalErrorBoundary key={activeModal} modalName={activeModal} onClose={closeModal} lang={lang}>
            {activeModal === 'HELP_DETAIL' && (
              <ModalWrapper isOpen={true} onClose={closeModal} type="center">
                <HelpDetailModal
                  isOpen={true}
                  onClose={closeModal}
                  helpKey={
                    modalData?.helpKey ||
                    (modalData?.topicKey === 'extra' || modalData?.topicKey === 'repair'
                      ? 'masterRepair'
                      : modalData?.topicKey) ||
                    ''
                  }
                  lang={lang}
                  overrideTitle={modalData?.overrideTitle}
                  overrideDesc={modalData?.overrideDesc}
                />
              </ModalWrapper>
            )}
            {activeModal === 'GITHUB_UPDATE' && (
              <ModalWrapper isOpen={true} onClose={closeModal} type="center" maxWidth="max-w-2xl">
                <GitHubUpdateModal
                  isOpen={true}
                  onClose={closeModal}
                  lang={lang}
                  releaseInfo={modalData?.releaseInfo}
                  currentVersion={modalData?.currentVersion || CURRENT_APP_VERSION}
                  latestVersion={modalData?.latestVersion || CURRENT_APP_VERSION}
                />
              </ModalWrapper>
            )}
            {activeModal === 'WIZARD_GUIDE' && (
              <ModalWrapper isOpen={true} onClose={closeModal} type="center" maxWidth="max-w-3xl">
                <WizardGuideModal
                  isOpen={true}
                  onClose={closeModal}
                  lang={lang}
                  issue={modalData?.issue || null}
                  relatedIssues={modalData?.relatedIssues}
                  onExecuteBuiltinFix={modalData?.onExecuteBuiltinFix}
                />
              </ModalWrapper>
            )}
            {activeModal === 'REBOOT_GUIDANCE' && (
              <ModalWrapper
                isOpen={true}
                onClose={closeModal}
                type="center"
                maxWidth="max-w-2xl"
                preventCloseOnOutsideClick={true}
              >
                <RebootGuidanceModal
                  isOpen={true}
                  onClose={closeModal}
                  lang={lang}
                  session={modalData?.session || null}
                  onCancelReboot={modalData?.onCancelReboot}
                />
              </ModalWrapper>
            )}
          </ModalErrorBoundary>
        </Suspense>
      )}
    </>
  );
};

export default ModalRenderer;
