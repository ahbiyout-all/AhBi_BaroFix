import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  CloudDownload,
  CloudUpload,
  Loader2,
  Save,
  Server,
  ShieldCheck,
  Wifi
} from 'lucide-react';
import {
  ExceptionSyncStatusRecord,
  SERVER_DEFAULT_PORT,
  ServerEndpointConfig,
  buildServerBaseUrl,
  getSessionPairingKey,
  normalizeServerEndpoint,
  saveServerEndpoint,
  setSessionPairingKey,
  testReportServerEndpoint,
  validateServerHost
} from '@/services/reportServerService';

export interface ExceptionServerSyncPanelProps {
  isLight: boolean;
  isKo: boolean;
  endpoint: ServerEndpointConfig;
  syncStatus: ExceptionSyncStatusRecord | null;
  syncBusy: boolean;
  localManualCount: number;
  localAutoCount: number;
  localStatsCount: number;
  confirmReplaceAction: 'pull' | 'push' | null;
  onConfirmReplaceActionChange: (action: 'pull' | 'push' | null) => void;
  onEndpointSaved: (saved: ServerEndpointConfig) => void;
  onStatusChange: (status: ExceptionSyncStatusRecord | null) => void;
  onClearStatus: () => void;
  onPull: (mode: 'merge' | 'replace', overrideEndpoint?: ServerEndpointConfig) => Promise<void>;
  onPush: (mode: 'merge' | 'replace', overrideEndpoint?: ServerEndpointConfig) => Promise<void>;
  onNotice: (ok: boolean, text: string) => void;
}

const formatSyncTimestamp = (iso?: string): string => {
  if (!iso) return '-';
  return iso.replace('T', ' ').slice(0, 19);
};

export const ExceptionServerSyncPanel: React.FC<ExceptionServerSyncPanelProps> = ({
  isLight,
  isKo,
  endpoint,
  syncStatus,
  syncBusy,
  localManualCount,
  localAutoCount,
  localStatsCount,
  confirmReplaceAction,
  onConfirmReplaceActionChange,
  onEndpointSaved,
  onStatusChange,
  onClearStatus,
  onPull,
  onPush,
  onNotice
}) => {
  const [form, setForm] = useState<ServerEndpointConfig>(() => endpoint);
  const [pairingKey, setPairingKey] = useState<string>(() => getSessionPairingKey());
  const [syncMode, setSyncMode] = useState<'merge' | 'replace'>('merge');
  const [testing, setTesting] = useState(false);

  useEffect(() => {
    setForm(endpoint);
  }, [endpoint.host, endpoint.port, endpoint.useHttps, endpoint.senderLabel, endpoint.savedAt]);

  useEffect(() => {
    setPairingKey(getSessionPairingKey());
  }, []);

  const mutedText = isLight ? 'text-slate-600' : 'text-slate-400';
  const hairline = isLight ? 'border-slate-200' : 'border-white/10';
  const surfaceCard = isLight ? 'bg-slate-50/80 border-slate-200' : 'bg-slate-950/50 border-white/10';
  const inputClass = isLight
    ? 'w-full px-3 py-2 rounded-lg border border-slate-300 bg-white text-slate-900 text-xs focus:outline-none focus-visible:ring-2 focus-visible:ring-teal-500/40'
    : 'w-full px-3 py-2 rounded-lg border border-white/15 bg-slate-950/70 text-slate-100 text-xs focus:outline-none focus-visible:ring-2 focus-visible:ring-teal-400/40';

  const hostValidation = useMemo(() => {
    if (!form.host.trim()) return null;
    return validateServerHost(form.host);
  }, [form.host]);

  const savedBaseUrl = buildServerBaseUrl(endpoint);
  const hasUnsavedChanges =
    form.host.trim() !== endpoint.host ||
    Number(form.port) !== endpoint.port ||
    Boolean(form.useHttps) !== Boolean(endpoint.useHttps) ||
    form.senderLabel.trim() !== endpoint.senderLabel;

  const statusMeta = useMemo(() => {
    if (!endpoint.host.trim()) {
      return {
        label: isKo ? '서버 미설정' : 'Not configured',
        tone: isLight
          ? 'bg-amber-50 border-amber-200 text-amber-900'
          : 'bg-amber-950/30 border-amber-500/30 text-amber-200',
        dot: 'bg-amber-500'
      };
    }
    if (syncStatus?.lastStatus === 'error') {
      return {
        label: isKo ? '최근 시도 오류' : 'Last attempt failed',
        tone: isLight
          ? 'bg-rose-50 border-rose-200 text-rose-900'
          : 'bg-rose-950/30 border-rose-500/30 text-rose-200',
        dot: 'bg-rose-500'
      };
    }
    if (syncStatus?.lastStatus === 'ok' && syncStatus.lastAction === 'ping') {
      return {
        label: isKo ? '연결 확인됨' : 'Connected',
        tone: isLight
          ? 'bg-teal-50 border-teal-200 text-teal-900'
          : 'bg-teal-950/30 border-teal-500/30 text-teal-200',
        dot: 'bg-teal-500'
      };
    }
    if (syncStatus?.lastStatus === 'ok') {
      return {
        label: isKo ? '동기화 완료' : 'Synced',
        tone: isLight
          ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
          : 'bg-emerald-950/30 border-emerald-500/30 text-emerald-200',
        dot: 'bg-emerald-500'
      };
    }
    return {
      label: isKo ? '설정됨 · 미확인' : 'Configured · Untested',
      tone: isLight
        ? 'bg-slate-50 border-slate-200 text-slate-800'
        : 'bg-slate-950/50 border-white/10 text-slate-200',
      dot: 'bg-slate-400'
    };
  }, [endpoint.host, syncStatus, isKo, isLight]);

  const validateAndNormalizeForm = (): ServerEndpointConfig | null => {
    const check = validateServerHost(form.host);
    if (!check.valid) {
      onNotice(false, (isKo ? check.errorKo : check.errorEn) || (isKo ? '올바른 서버 주소를 입력해 주세요.' : 'Invalid host.'));
      return null;
    }
    const portNum = Number(form.port);
    if (!Number.isInteger(portNum) || portNum < 1 || portNum > 65535) {
      onNotice(false, isKo ? '포트 번호는 1~65535 사이여야 합니다.' : 'Port must be between 1 and 65535.');
      return null;
    }
    return normalizeServerEndpoint({ ...form, host: check.host, port: portNum });
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    const normalized = validateAndNormalizeForm();
    if (!normalized) return;
    const saved = saveServerEndpoint(normalized);
    setSessionPairingKey(pairingKey);
    setForm(saved);
    onEndpointSaved(saved);
    onNotice(
      true,
      isKo
        ? `보고서 수신 서버 설정을 저장했습니다. (${buildServerBaseUrl(saved)})`
        : `Saved report server endpoint (${buildServerBaseUrl(saved)}).`
    );
  };

  const handlePing = async () => {
    const normalized = validateAndNormalizeForm();
    if (!normalized) return;
    setSessionPairingKey(pairingKey);
    setTesting(true);
    const targetUrl = buildServerBaseUrl(normalized);
    try {
      const res = await testReportServerEndpoint(normalized);
      if (res.success) {
        onStatusChange({
          lastAction: 'ping',
          lastStatus: 'ok',
          lastSyncedAt: new Date().toISOString(),
          lastEndpoint: targetUrl,
          lastLatencyMs: res.latencyMs,
          serverVersion: res.version,
          authRequired: res.authRequired
        });
        const verTxt = res.version ? ` v${res.version}` : '';
        const authTxt = res.authRequired
          ? isKo
            ? ' · 공유 키 필요'
            : ' · Key required'
          : '';
        onNotice(
          true,
          isKo
            ? `서버 연결 확인 성공 (${res.latencyMs ?? 0}ms)${verTxt}${authTxt}`
            : `Server reachable (${res.latencyMs ?? 0}ms)${verTxt}${authTxt}`
        );
      } else {
        const errMsg = res.error || (isKo ? '서버에 연결할 수 없습니다.' : 'Could not reach server.');
        onStatusChange({
          lastAction: 'ping',
          lastStatus: 'error',
          lastSyncedAt: new Date().toISOString(),
          lastEndpoint: targetUrl,
          lastError: errMsg
        });
        onNotice(false, errMsg);
      }
    } finally {
      setTesting(false);
    }
  };

  const handleTriggerSync = (action: 'pull' | 'push') => {
    const normalized = validateAndNormalizeForm();
    if (!normalized) return;
    setSessionPairingKey(pairingKey);
    const saved = hasUnsavedChanges ? saveServerEndpoint(normalized) : endpoint;
    if (hasUnsavedChanges) {
      setForm(saved);
      onEndpointSaved(saved);
    }
    if (syncMode === 'replace') {
      onConfirmReplaceActionChange(action);
      return;
    }
    onConfirmReplaceActionChange(null);
    if (action === 'pull') {
      void onPull('merge', saved);
    } else {
      void onPush('merge', saved);
    }
  };

  const handleExecuteConfirmedReplace = () => {
    if (!confirmReplaceAction) return;
    const action = confirmReplaceAction;
    onConfirmReplaceActionChange(null);
    const normalized = validateAndNormalizeForm();
    if (!normalized) return;
    setSessionPairingKey(pairingKey);
    const saved = hasUnsavedChanges ? saveServerEndpoint(normalized) : endpoint;
    if (hasUnsavedChanges) {
      setForm(saved);
      onEndpointSaved(saved);
    }
    if (action === 'pull') {
      void onPull('replace', saved);
    } else {
      void onPush('replace', saved);
    }
  };

  const lastActionLabel = (action: ExceptionSyncStatusRecord['lastAction']): string => {
    if (action === 'pull') return isKo ? '서버에서 받기' : 'Pull';
    if (action === 'push') return isKo ? '서버로 올리기' : 'Push';
    return isKo ? '연결 테스트' : 'Ping';
  };

  return (
    <div className="flex-1 overflow-y-auto px-6 py-5 space-y-5">
      {/* Live Status Card */}
      <div
        data-testid="fp-sync-status-card"
        className={`rounded-xl border p-4 space-y-2.5 ${statusMeta.tone}`}
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <span className={`w-2 h-2 rounded-full shrink-0 ${statusMeta.dot}`} aria-hidden="true" />
            <span className="text-xs font-bold">{statusMeta.label}</span>
            {savedBaseUrl && (
              <span className="text-[11px] font-mono opacity-85 truncate">{savedBaseUrl}</span>
            )}
          </div>
          {syncStatus && (
            <button
              type="button"
              onClick={onClearStatus}
              className="text-[11px] font-semibold underline-offset-2 hover:underline opacity-80 cursor-pointer shrink-0"
            >
              {isKo ? '상태 기록 지우기' : 'Clear status'}
            </button>
          )}
        </div>

        {syncStatus ? (
          <div className="space-y-1 text-[11px]">
            <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 tabular-nums opacity-90">
              <span className="font-semibold">{lastActionLabel(syncStatus.lastAction)}</span>
              {syncStatus.lastMode && (
                <>
                  <span aria-hidden="true">·</span>
                  <span>
                    {syncStatus.lastMode === 'replace'
                      ? isKo
                        ? '교체 모드'
                        : 'Replace'
                      : isKo
                      ? '병합 모드'
                      : 'Merge'}
                  </span>
                </>
              )}
              <span aria-hidden="true">·</span>
              <span className="font-mono">{formatSyncTimestamp(syncStatus.lastSyncedAt)}</span>
              {typeof syncStatus.lastRevision === 'number' && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono font-semibold">r{syncStatus.lastRevision}</span>
                </>
              )}
              {typeof syncStatus.lastLatencyMs === 'number' && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono">{syncStatus.lastLatencyMs}ms</span>
                </>
              )}
              {syncStatus.serverVersion && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono">v{syncStatus.serverVersion}</span>
                </>
              )}
              {syncStatus.authRequired && (
                <>
                  <span aria-hidden="true">·</span>
                  <span>{isKo ? '인증키 필요' : 'Auth required'}</span>
                </>
              )}
            </div>

            {syncStatus.lastStatus === 'ok' &&
              (typeof syncStatus.addedManualCount === 'number' ||
                typeof syncStatus.addedStatsCount === 'number' ||
                typeof syncStatus.serverManualCount === 'number' ||
                typeof syncStatus.serverStatsCount === 'number') && (
                <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 tabular-nums opacity-85">
                  {typeof syncStatus.addedManualCount === 'number' && (
                    <span>
                      {isKo ? `사용자 예외 +${syncStatus.addedManualCount}건` : `+${syncStatus.addedManualCount} manual`}
                    </span>
                  )}
                  {typeof syncStatus.addedStatsCount === 'number' && (
                    <span>
                      {isKo ? `누적 통계 +${syncStatus.addedStatsCount}회차` : `+${syncStatus.addedStatsCount} scan(s)`}
                    </span>
                  )}
                  {(typeof syncStatus.serverManualCount === 'number' ||
                    typeof syncStatus.serverStatsCount === 'number') && (
                    <span>
                      {isKo
                        ? `(서버 보관: 사용자 예외 ${syncStatus.serverManualCount ?? 0}건 · 통계 ${syncStatus.serverStatsCount ?? 0}회차)`
                        : `(Server: ${syncStatus.serverManualCount ?? 0} manual · ${syncStatus.serverStatsCount ?? 0} scans)`}
                    </span>
                  )}
                </div>
              )}

            {syncStatus.lastStatus === 'error' && syncStatus.lastError && (
              <p className="flex items-start gap-1.5 font-medium pt-0.5">
                <AlertCircle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                <span className="break-words">{syncStatus.lastError}</span>
              </p>
            )}
          </div>
        ) : (
          <p className="text-[11px] opacity-85">
            {!endpoint.host.trim()
              ? isKo
                ? '아래에 보고서 수신 서버의 IP 주소와 포트를 입력해 저장하면 다른 PC와 예외 목록 및 누적 통계를 중앙 동기화할 수 있습니다.'
                : 'Enter the report receiver server IP and port below to centrally sync exceptions and stats.'
              : isKo
              ? '아직 이 PC에서 수행한 동기화 또는 연결 테스트 기록이 없습니다.'
              : 'No sync or connection check recorded on this PC yet.'}
          </p>
        )}
      </div>

      {/* Endpoint Configuration Form */}
      <form
        onSubmit={handleSave}
        data-testid="fp-sync-config-form"
        className={`rounded-xl border p-4 space-y-4 ${surfaceCard}`}
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Server className={`w-4 h-4 ${isLight ? 'text-teal-700' : 'text-teal-400'}`} />
            <h3 className="text-xs font-bold">
              {isKo ? '보고서 수신 서버 연결 설정' : 'Report Receiver Server Endpoint'}
            </h3>
          </div>
          {hasUnsavedChanges && (
            <span className={`text-[11px] font-semibold ${isLight ? 'text-amber-700' : 'text-amber-300'}`}>
              {isKo ? '저장되지 않은 변경사항 있음' : 'Unsaved changes'}
            </span>
          )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <label className="sm:col-span-2 block space-y-1.5">
            <span className={`text-[11px] font-semibold block ${mutedText}`}>
              {isKo ? '서버 IP 주소 또는 호스트명' : 'Server IP / Hostname'}
            </span>
            <input
              type="text"
              data-testid="fp-sync-input-host"
              value={form.host}
              onChange={(e) => setForm({ ...form, host: e.target.value })}
              placeholder="192.168.0.10"
              className={`${inputClass} font-mono`}
            />
            {hostValidation && !hostValidation.valid && (
              <span className={`block text-[11px] ${isLight ? 'text-rose-700' : 'text-rose-300'}`}>
                {isKo ? hostValidation.errorKo : hostValidation.errorEn}
              </span>
            )}
          </label>
          <label className="block space-y-1.5">
            <span className={`text-[11px] font-semibold block ${mutedText}`}>
              {isKo ? '포트' : 'Port'}
            </span>
            <input
              type="number"
              data-testid="fp-sync-input-port"
              min={1}
              max={65535}
              value={form.port > 0 ? form.port : ''}
              onChange={(e) => {
                const rawVal = e.target.value.trim();
                const parsed = rawVal === '' ? 0 : Number(rawVal);
                setForm({ ...form, port: Number.isFinite(parsed) ? Math.max(0, Math.min(65535, Math.trunc(parsed))) : 0 });
              }}
              onBlur={() => {
                if (!form.port || form.port < 1) {
                  setForm((prev) => ({ ...prev, port: SERVER_DEFAULT_PORT }));
                }
              }}
              className={`${inputClass} font-mono tabular-nums`}
            />
          </label>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <label className="block space-y-1.5">
            <span className={`text-[11px] font-semibold block ${mutedText}`}>
              {isKo ? '작업 PC / 담당자 표시 이름 (선택)' : 'Workbench / Tech Label (Optional)'}
            </span>
            <input
              type="text"
              data-testid="fp-sync-input-label"
              maxLength={60}
              value={form.senderLabel}
              onChange={(e) => setForm({ ...form, senderLabel: e.target.value })}
              placeholder={isKo ? '예: 매장 작업대 1번' : 'e.g. Repair Bench 1'}
              className={inputClass}
            />
          </label>
          <label className="block space-y-1.5">
            <span className={`text-[11px] font-semibold block ${mutedText}`}>
              {isKo ? '서버 공유 키 (선택 · 메모리 전용)' : 'Pairing Key (Optional · Memory only)'}
            </span>
            <input
              type="password"
              data-testid="fp-sync-input-key"
              value={pairingKey}
              onChange={(e) => setPairingKey(e.target.value)}
              placeholder={isKo ? '서버에 키 설정 시 입력' : 'Enter if server requires key'}
              autoComplete="off"
              className={inputClass}
            />
            <span className={`block text-[10.5px] ${mutedText}`}>
              {isKo
                ? '세션 메모리에만 유지되며 디스크에 저장되지 않습니다.'
                : 'Kept only in session memory and never persisted to disk.'}
            </span>
          </label>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
          <label className="inline-flex items-center gap-2 text-xs cursor-pointer select-none">
            <input
              type="checkbox"
              data-testid="fp-sync-input-https"
              checked={form.useHttps}
              onChange={(e) => setForm({ ...form, useHttps: e.target.checked })}
            />
            <span className={mutedText}>
              {isKo ? 'HTTPS 보안 연결 사용 (기본 사내망 HTTP)' : 'Use HTTPS (default LAN HTTP)'}
            </span>
          </label>

          <div className="flex items-center gap-2">
            <button
              type="button"
              data-testid="fp-sync-ping-btn"
              disabled={testing || syncBusy}
              onClick={() => void handlePing()}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-xs font-semibold whitespace-nowrap cursor-pointer disabled:opacity-50 transition-colors ${
                isLight
                  ? 'bg-white border-slate-300 text-slate-800 hover:bg-slate-100'
                  : 'bg-white/5 border-white/15 text-slate-200 hover:bg-white/10'
              }`}
            >
              {testing ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Wifi className="w-3.5 h-3.5" />}
              <span>{isKo ? '연결 테스트' : 'Test Connection'}</span>
            </button>
            <button
              type="submit"
              data-testid="fp-sync-save-btn"
              disabled={syncBusy}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-teal-600 hover:bg-teal-500 text-white text-xs font-bold whitespace-nowrap cursor-pointer disabled:opacity-50 transition-colors"
            >
              <Save className="w-3.5 h-3.5" />
              <span>{isKo ? '설정 저장' : 'Save Endpoint'}</span>
            </button>
          </div>
        </div>
      </form>

      {/* Central Synchronization Controls */}
      <div className={`rounded-xl border p-4 space-y-4 ${surfaceCard}`}>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="space-y-0.5">
            <h3 className="text-xs font-bold">
              {isKo ? '중앙 동기화 실행' : 'Run Central Sync'}
            </h3>
            <p className={`text-[11px] tabular-nums ${mutedText}`}>
              {isKo
                ? `현재 로컬: 사용자 예외 ${localManualCount}건 · 자동 등록 ${localAutoCount}건 · 누적 통계 ${localStatsCount}회차`
                : `Local: ${localManualCount} manual · ${localAutoCount} auto · ${localStatsCount} scan(s)`}
            </p>
          </div>

          <div
            className={`inline-flex items-center gap-1 p-1 rounded-lg ${
              isLight ? 'bg-slate-200/70' : 'bg-slate-900'
            }`}
          >
            <button
              type="button"
              data-testid="fp-sync-mode-merge"
              onClick={() => {
                setSyncMode('merge');
                onConfirmReplaceActionChange(null);
              }}
              className={`px-2.5 py-1 rounded-md text-[11px] font-semibold whitespace-nowrap cursor-pointer transition-colors ${
                syncMode === 'merge'
                  ? isLight
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'bg-slate-700 text-white shadow-xs'
                  : mutedText
              }`}
            >
              {isKo ? '병합 (권장)' : 'Merge (Safe)'}
            </button>
            <button
              type="button"
              data-testid="fp-sync-mode-replace"
              onClick={() => setSyncMode('replace')}
              className={`px-2.5 py-1 rounded-md text-[11px] font-semibold whitespace-nowrap cursor-pointer transition-colors ${
                syncMode === 'replace'
                  ? isLight
                    ? 'bg-white text-rose-700 shadow-xs'
                    : 'bg-rose-950/70 text-rose-200 shadow-xs'
                  : mutedText
              }`}
            >
              {isKo ? '전체 교체' : 'Replace'}
            </button>
          </div>
        </div>

        <p className={`text-[11px] leading-relaxed ${mutedText}`}>
          {syncMode === 'merge'
            ? isKo
              ? '병합 모드는 기존 항목을 보존하면서 새 사용자 예외·자동 등록 이력·누적 통계 회차만 안전하게 추가합니다.'
              : 'Merge preserves existing rules and adds only missing manual entries, auto-registrations, and scan statistics.'
            : isKo
            ? '주의: 전체 교체 모드는 대상(이 PC 또는 서버)의 예외 목록과 누적 통계를 덮어씁니다. 실행 전 한 번 더 확인합니다.'
            : 'Warning: Replace overwrites the target (this PC or the server). A confirmation step will be shown before running.'}
        </p>

        {confirmReplaceAction && (
          <div
            role="alertdialog"
            aria-label={isKo ? '전체 교체 확인' : 'Confirm replace sync'}
            className={`p-3 rounded-lg border flex flex-wrap items-center justify-between gap-2 text-xs ${
              isLight
                ? 'bg-rose-50 border-rose-200 text-rose-900'
                : 'bg-rose-950/35 border-rose-500/35 text-rose-100'
            }`}
          >
            <span className="font-semibold">
              {confirmReplaceAction === 'pull'
                ? isKo
                  ? '이 PC의 예외 목록과 누적 통계를 서버 데이터로 완전히 덮어쓸까요?'
                  : 'Overwrite local exceptions and stats with server data?'
                : isKo
                ? '서버의 중앙 예외 목록과 누적 통계를 이 PC 데이터로 완전히 덮어쓸까요?'
                : 'Overwrite central server exceptions and stats with local data?'}
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                data-testid="fp-sync-confirm-replace-btn"
                onClick={handleExecuteConfirmedReplace}
                className="px-3 py-1 rounded-md bg-rose-600 hover:bg-rose-500 text-white text-[11px] font-bold whitespace-nowrap cursor-pointer"
              >
                {isKo ? '덮어쓰기 실행' : 'Confirm Replace'}
              </button>
              <button
                type="button"
                onClick={() => onConfirmReplaceActionChange(null)}
                className={`px-3 py-1 rounded-md border text-[11px] font-semibold whitespace-nowrap cursor-pointer ${
                  isLight
                    ? 'bg-white border-slate-300 text-slate-700 hover:bg-slate-100'
                    : 'bg-white/5 border-white/15 text-slate-200 hover:bg-white/10'
                }`}
              >
                {isKo ? '취소' : 'Cancel'}
              </button>
            </div>
          </div>
        )}

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            data-testid="fp-sync-pull-btn"
            disabled={syncBusy || testing}
            onClick={() => handleTriggerSync('pull')}
            className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-lg border text-xs font-bold whitespace-nowrap cursor-pointer disabled:opacity-50 transition-colors ${
              isLight
                ? 'bg-white border-slate-300 text-slate-800 hover:bg-slate-100'
                : 'bg-white/5 border-white/15 text-slate-100 hover:bg-white/10'
            }`}
          >
            {syncBusy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <CloudDownload className="w-3.5 h-3.5" />}
            <span>{isKo ? '서버에서 받기 (Pull)' : 'Pull from Server'}</span>
          </button>
          <button
            type="button"
            data-testid="fp-sync-push-btn"
            disabled={syncBusy || testing}
            onClick={() => handleTriggerSync('push')}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-teal-600 hover:bg-teal-500 text-white text-xs font-bold whitespace-nowrap cursor-pointer disabled:opacity-50 transition-colors"
          >
            {syncBusy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <CloudUpload className="w-3.5 h-3.5" />}
            <span>{isKo ? '서버로 올리기 (Push)' : 'Push to Server'}</span>
          </button>
        </div>
      </div>

      {/* Info Footer Note */}
      <div className={`pt-2 border-t flex items-start gap-2 text-[11px] leading-relaxed ${hairline} ${mutedText}`}>
        <ShieldCheck className={`w-4 h-4 shrink-0 mt-0.5 ${isLight ? 'text-teal-700' : 'text-teal-400'}`} />
        <p>
          {isKo
            ? '중앙 동기화 수신 API(/api/exceptions)는 설치형(Setup) AhBi_BaroFix 보고서 서버에서 제공됩니다. 출고 검수서·자동 진단 상단 [서버 IP] 설정과 동일한 주소를 공유하며, 공유 키는 디스크에 기록되지 않습니다.'
            : 'The central sync API (/api/exceptions) runs on installed (Setup) AhBi_BaroFix report servers. It shares the same server endpoint as delivery/diagnostic uploads, and pairing keys are never stored on disk.'}
        </p>
      </div>

      {syncStatus?.lastStatus === 'ok' && syncStatus.lastAction !== 'ping' && (
        <div className={`flex items-center gap-1.5 text-[11px] ${isLight ? 'text-emerald-700' : 'text-emerald-300'}`}>
          <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
          <span>
            {isKo
              ? `가장 최근 중앙 동기화: ${formatSyncTimestamp(syncStatus.lastSyncedAt)}`
              : `Last successful sync: ${formatSyncTimestamp(syncStatus.lastSyncedAt)}`}
          </span>
        </div>
      )}
    </div>
  );
};
