import React, { useEffect, useState } from 'react';
import {
  CheckCircle2,
  Loader2,
  RefreshCw,
  Save,
  Server,
  Trash2,
  Wifi,
  X,
  XCircle
} from 'lucide-react';
import { systemApi } from '@/services/systemApi';
import {
  SERVER_DEFAULT_PORT,
  ServerEndpointConfig,
  buildServerBaseUrl,
  getSessionPairingKey,
  loadPendingServerQueue,
  loadServerEndpoint,
  removePendingServerQueueItem,
  saveServerEndpoint,
  setSessionPairingKey,
  submitReportToConfiguredServer,
  validateServerHost
} from '@/services/reportServerService';

interface ServerSyncModalProps {
  isOpen: boolean;
  onClose: () => void;
  isLight: boolean;
  isKo: boolean;
  isInstalledEdition?: boolean;
  onConfigSaved?: (cfg: ServerEndpointConfig) => void;
}

export const ServerSyncModal: React.FC<ServerSyncModalProps> = ({
  isOpen,
  onClose,
  isLight,
  isKo,
  isInstalledEdition = false,
  onConfigSaved
}) => {
  const [form, setForm] = useState<ServerEndpointConfig>(() => loadServerEndpoint());
  const [pairingKey, setPairingKey] = useState<string>(() => getSessionPairingKey());
  const [testing, setTesting] = useState(false);
  const [retrying, setRetrying] = useState(false);
  const [queue, setQueue] = useState(() => loadPendingServerQueue());
  const [feedback, setFeedback] = useState<{ ok: boolean; text: string } | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    setForm(loadServerEndpoint());
    setPairingKey(getSessionPairingKey());
    setQueue(loadPendingServerQueue());
    setFeedback(null);
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const inputClass = isLight
    ? 'w-full px-3 py-1.5 rounded-lg border border-slate-300 bg-white text-slate-900 text-xs focus:outline-none focus:ring-2 focus:ring-indigo-500/40'
    : 'w-full px-3 py-1.5 rounded-lg border border-white/15 bg-slate-950/60 text-slate-100 text-xs focus:outline-none focus:ring-2 focus:ring-indigo-400/40';
  const mutedText = isLight ? 'text-slate-600' : 'text-slate-400';

  const handleSave = () => {
    const check = validateServerHost(form.host);
    if (!check.valid) {
      setFeedback({ ok: false, text: (isKo ? check.errorKo : check.errorEn) || 'Invalid host' });
      return;
    }
    const portNum = Number(form.port);
    if (!Number.isInteger(portNum) || portNum < 1 || portNum > 65535) {
      setFeedback({
        ok: false,
        text: isKo ? '포트 번호는 1~65535 사이여야 합니다.' : 'Port must be between 1 and 65535.'
      });
      return;
    }
    const saved = saveServerEndpoint({ ...form, host: check.host, port: portNum });
    setSessionPairingKey(pairingKey);
    setForm(saved);
    onConfigSaved?.(saved);
    setFeedback({
      ok: true,
      text: isKo
        ? `서버 주소가 저장되었습니다. (${buildServerBaseUrl(saved)})`
        : `Saved server endpoint (${buildServerBaseUrl(saved)}).`
    });
  };

  const handleTest = async () => {
    const check = validateServerHost(form.host);
    if (!check.valid) {
      setFeedback({ ok: false, text: (isKo ? check.errorKo : check.errorEn) || 'Invalid host' });
      return;
    }
    setTesting(true);
    setFeedback(null);
    try {
      const res = await systemApi.testReportServer({
        host: check.host,
        port: Number(form.port) || SERVER_DEFAULT_PORT,
        useHttps: form.useHttps,
        pairingKey: pairingKey.trim() || undefined
      });
      if (res.success && res.data?.ok) {
        const ver = res.data.version ? `v${res.data.version}` : '';
        const authTxt = res.data.authRequired
          ? isKo
            ? ' · 인증키 필요'
            : ' · Key Required'
          : '';
        setFeedback({
          ok: true,
          text: isKo
            ? `연결 성공 (${res.latencyMs ?? 0}ms) ${ver}${authTxt}`
            : `Connected (${res.latencyMs ?? 0}ms) ${ver}${authTxt}`
        });
      } else {
        setFeedback({
          ok: false,
          text: res.error || (isKo ? '서버에 연결할 수 없습니다.' : 'Could not reach server.')
        });
      }
    } finally {
      setTesting(false);
    }
  };

  const handleRetryQueue = async () => {
    const check = validateServerHost(form.host);
    if (!check.valid) {
      setFeedback({ ok: false, text: (isKo ? check.errorKo : check.errorEn) || 'Invalid host' });
      return;
    }
    setSessionPairingKey(pairingKey);
    const saved = saveServerEndpoint({ ...form, host: check.host, port: Number(form.port) || SERVER_DEFAULT_PORT });
    onConfigSaved?.(saved);

    setRetrying(true);
    let sent = 0;
    let failed = 0;
    try {
      const current = loadPendingServerQueue();
      for (const item of current) {
        const res = await submitReportToConfiguredServer(item.report, saved);
        if (res.success) {
          removePendingServerQueueItem(item.queueId);
          sent++;
        } else {
          failed++;
        }
      }
      setQueue(loadPendingServerQueue());
      setFeedback({
        ok: failed === 0,
        text: isKo
          ? `재전송 완료: 성공 ${sent}건 / 실패 ${failed}건`
          : `Retry complete: ${sent} sent / ${failed} failed`
      });
    } finally {
      setRetrying(false);
    }
  };

  return (
    <div
      data-testid="server-sync-modal"
      role="dialog"
      aria-modal="true"
      aria-label={isKo ? '보고서 전송 서버 설정' : 'Report Server Settings'}
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 backdrop-blur-sm p-4"
      onClick={onClose}
    >
      <div
        className={`w-full max-w-lg rounded-2xl border shadow-2xl overflow-hidden ${
          isLight
            ? 'bg-white border-slate-200 text-slate-900'
            : 'bg-slate-900 border-white/15 text-slate-100'
        }`}
        onClick={(e) => e.stopPropagation()}
      >
        <div
          className={`px-4 py-3 border-b flex items-center justify-between gap-2 ${
            isLight ? 'bg-slate-50 border-slate-200' : 'bg-slate-900 border-white/10'
          }`}
        >
          <div className="flex items-center gap-2 min-w-0">
            <Server className="w-4 h-4 text-indigo-500 shrink-0" />
            <h3 className="text-sm font-bold truncate">
              {isKo ? '보고서 전송 서버 설정' : 'Report Server Settings'}
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={isKo ? '닫기' : 'Close'}
            className={`p-1 rounded-lg cursor-pointer ${isLight ? 'hover:bg-slate-200' : 'hover:bg-white/10'}`}
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-4 space-y-3.5 max-h-[80vh] overflow-y-auto">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
            <label className="sm:col-span-2 block space-y-1">
              <span className={`text-[11px] font-semibold ${mutedText}`}>
                {isKo ? '서버 IP 주소 (또는 호스트명)' : 'Server IP Address / Host'}
              </span>
              <input
                type="text"
                data-testid="server-host-input"
                placeholder="192.168.0.10"
                className={inputClass}
                value={form.host}
                onChange={(e) => setForm({ ...form, host: e.target.value })}
              />
            </label>
            <label className="block space-y-1">
              <span className={`text-[11px] font-semibold ${mutedText}`}>
                {isKo ? '포트' : 'Port'}
              </span>
              <input
                type="number"
                data-testid="server-port-input"
                min={1}
                max={65535}
                className={inputClass}
                value={form.port}
                onChange={(e) => setForm({ ...form, port: Number(e.target.value) || SERVER_DEFAULT_PORT })}
              />
            </label>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <label className="block space-y-1">
              <span className={`text-[11px] font-semibold ${mutedText}`}>
                {isKo ? '보내는 PC / 담당자명 (선택)' : 'Sender / Tech Label (Optional)'}
              </span>
              <input
                type="text"
                placeholder={isKo ? '예: 작업대 1번 / 김기사' : 'e.g. Bench 1 / Alex'}
                className={inputClass}
                value={form.senderLabel}
                onChange={(e) => setForm({ ...form, senderLabel: e.target.value })}
              />
            </label>
            <label className="block space-y-1">
              <span className={`text-[11px] font-semibold ${mutedText}`}>
                {isKo ? '서버 공유 키 (선택 · 세션 유지)' : 'Pairing Key (Optional · Session)'}
              </span>
              <input
                type="password"
                placeholder={isKo ? '서버에 키 설정 시 입력' : 'If required by server'}
                className={inputClass}
                value={pairingKey}
                onChange={(e) => setPairingKey(e.target.value)}
              />
            </label>
          </div>

          <label className="inline-flex items-center gap-2 text-xs cursor-pointer select-none">
            <input
              type="checkbox"
              checked={form.useHttps}
              onChange={(e) => setForm({ ...form, useHttps: e.target.checked })}
            />
            <span className={mutedText}>
              {isKo ? 'HTTPS 보안 연결 사용 (기본 HTTP 사내망)' : 'Use HTTPS (default HTTP LAN)'}
            </span>
          </label>

          {!isInstalledEdition && (
            <div
              className={`p-2.5 rounded-lg border text-[11px] leading-relaxed ${
                isLight
                  ? 'bg-amber-50 border-amber-200 text-amber-900'
                  : 'bg-amber-950/30 border-amber-500/30 text-amber-200'
              }`}
            >
              {isKo
                ? '보고서를 수신·보관하는 서버 기능은 설치형(Install) 버전에서만 제공됩니다. 현재 버전은 서버 IP로 보고서를 전송하는 클라이언트 모드로 동작합니다.'
                : 'The report receiver server runs only on the Installed edition. This edition operates as a sending client.'}
            </div>
          )}

          {feedback && (
            <div
              className={`p-2.5 rounded-lg border text-xs flex items-center gap-2 ${
                feedback.ok
                  ? isLight
                    ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                    : 'bg-emerald-950/40 border-emerald-500/40 text-emerald-200'
                  : isLight
                  ? 'bg-rose-50 border-rose-200 text-rose-800'
                  : 'bg-rose-950/40 border-rose-500/40 text-rose-200'
              }`}
            >
              {feedback.ok ? (
                <CheckCircle2 className="w-4 h-4 shrink-0" />
              ) : (
                <XCircle className="w-4 h-4 shrink-0" />
              )}
              <span className="break-words">{feedback.text}</span>
            </div>
          )}

          <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
            <button
              type="button"
              disabled={testing}
              onClick={handleTest}
              data-testid="server-test-button"
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-xs font-semibold cursor-pointer transition-colors disabled:opacity-50 ${
                isLight
                  ? 'bg-slate-50 border-slate-300 text-slate-800 hover:bg-slate-100'
                  : 'bg-white/5 border-white/15 text-slate-200 hover:bg-white/10'
              }`}
            >
              {testing ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Wifi className="w-3.5 h-3.5" />}
              <span>{isKo ? '연결 테스트' : 'Test Connection'}</span>
            </button>
            <button
              type="button"
              onClick={handleSave}
              data-testid="server-save-button"
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold cursor-pointer transition-colors"
            >
              <Save className="w-3.5 h-3.5" />
              <span>{isKo ? 'IP 주소 저장' : 'Save Server'}</span>
            </button>
          </div>

          {/* Pending offline queue */}
          <div
            className={`pt-3 border-t space-y-2 ${isLight ? 'border-slate-200' : 'border-white/10'}`}
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-bold">
                {isKo ? `전송 대기열 (${queue.length}건)` : `Pending Queue (${queue.length})`}
              </span>
              {queue.length > 0 && (
                <button
                  type="button"
                  disabled={retrying}
                  onClick={handleRetryQueue}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-emerald-600 hover:bg-emerald-500 text-white text-[11px] font-bold cursor-pointer disabled:opacity-50"
                >
                  {retrying ? <Loader2 className="w-3 h-3 animate-spin" /> : <RefreshCw className="w-3 h-3" />}
                  <span>{isKo ? '전체 재전송' : 'Retry All'}</span>
                </button>
              )}
            </div>
            {queue.length === 0 ? (
              <p className={`text-[11px] ${mutedText}`}>
                {isKo ? '대기 중인 미전송 보고서가 없습니다.' : 'No pending reports waiting to upload.'}
              </p>
            ) : (
              <div className="space-y-1.5 max-h-40 overflow-y-auto">
                {queue.map((item) => (
                  <div
                    key={item.queueId}
                    className={`px-2.5 py-1.5 rounded-lg border flex items-center justify-between gap-2 text-[11px] ${
                      isLight ? 'bg-slate-50 border-slate-200' : 'bg-slate-950/40 border-white/10'
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="font-semibold truncate">{item.report.title}</div>
                      <div className={`truncate text-[10px] ${mutedText}`}>
                        {item.lastError || (isKo ? '오프라인 대기 중' : 'Waiting')}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => setQueue(removePendingServerQueueItem(item.queueId))}
                      className="p-1 text-rose-500 hover:bg-rose-500/10 rounded cursor-pointer shrink-0"
                      aria-label={isKo ? '대기열에서 삭제' : 'Remove'}
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
