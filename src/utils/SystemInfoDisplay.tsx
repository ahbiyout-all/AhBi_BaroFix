import React, { useState, useEffect } from 'react';
import {
  parseSystemInfo,
  fetchSystemInfo,
  SystemInfoData,
  createEmptySystemInfo
} from './systemInfoParser';
import {
  Cpu,
  HardDrive,
  ShieldCheck,
  Clock,
  Terminal,
  Copy,
  Check,
  RefreshCw,
  Server,
  Layers,
  FileText,
  AlertCircle
} from 'lucide-react';

interface SystemInfoDisplayProps {
  initialRawOutput?: string;
  autoFetch?: boolean;
  onDataParsed?: (data: SystemInfoData) => void;
  className?: string;
}

export const SystemInfoDisplay: React.FC<SystemInfoDisplayProps> = ({
  initialRawOutput,
  autoFetch = false,
  onDataParsed,
  className = ''
}) => {
  const [data, setData] = useState<SystemInfoData>(() =>
    initialRawOutput ? parseSystemInfo(initialRawOutput) : createEmptySystemInfo()
  );
  const [rawText, setRawText] = useState<string>(initialRawOutput || '');
  const [activeTab, setActiveTab] = useState<'overview' | 'hardware' | 'hotfixes' | 'json' | 'paste'>('overview');
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [copied, setCopied] = useState<boolean>(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  // Auto fetch if requested and no initial text provided
  useEffect(() => {
    if (autoFetch && !initialRawOutput) {
      handleLiveFetch();
    }
  }, [autoFetch, initialRawOutput]);

  const handleLiveFetch = async () => {
    setIsLoading(true);
    setErrorMessage(null);
    try {
      const res = await fetchSystemInfo(15000);
      if (res.success && res.data) {
        setData(res.data);
        setRawText(res.rawOutput || '');
        if (onDataParsed) onDataParsed(res.data);
      } else {
        setErrorMessage(res.error || 'Failed to retrieve systeminfo data.');
      }
    } catch (err: any) {
      setErrorMessage(err?.message || 'Error occurred while running systeminfo.');
    } finally {
      setIsLoading(false);
    }
  };

  const handleParsePastedText = () => {
    if (!rawText.trim()) return;
    const parsed = parseSystemInfo(rawText);
    setData(parsed);
    if (onDataParsed) onDataParsed(parsed);
    setActiveTab('overview');
  };

  const handleCopyJson = () => {
    navigator.clipboard.writeText(JSON.stringify(data, null, 2));
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const norm = data.normalized;
  const isPopulated = Boolean(data.hostName || data.osName || norm.buildNumber > 0);

  return (
    <div className={`flex flex-col bg-slate-900 border border-slate-800 rounded-2xl overflow-hidden shadow-xl text-slate-200 ${className}`}>
      {/* Top Header Bar */}
      <div className="flex items-center justify-between px-5 py-3.5 bg-slate-950/80 border-b border-slate-800/80">
        <div className="flex items-center gap-2.5">
          <div className="p-2 bg-indigo-500/10 text-indigo-400 rounded-lg border border-indigo-500/20">
            <Terminal className="w-4 h-4" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <span className="text-xs font-bold font-mono tracking-wider text-white">
                systeminfo Parser Engine
              </span>
              {norm.isWindows11 && (
                <span className="px-2 py-0.5 text-[10px] font-black tracking-wide bg-sky-500/20 text-sky-300 border border-sky-500/30 rounded-full">
                  Windows 11 Verified
                </span>
              )}
              {norm.isWindows10 && (
                <span className="px-2 py-0.5 text-[10px] font-black tracking-wide bg-blue-500/20 text-blue-300 border border-blue-500/30 rounded-full">
                  Windows 10
                </span>
              )}
            </div>
            <p className="text-[10px] text-slate-400 font-mono">
              Granular OS Disambiguation (Build {norm.buildNumber || 'N/A'} • {norm.releaseName})
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={handleLiveFetch}
            disabled={isLoading}
            className="flex items-center gap-1.5 px-3 py-1.5 bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 text-white rounded-lg text-xs font-semibold transition-all shadow-md shadow-indigo-600/20 cursor-pointer active:scale-95"
            title="Run 'systeminfo' on this machine"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isLoading ? 'animate-spin' : ''}`} />
            <span>{isLoading ? 'Scanning...' : 'Live Scan'}</span>
          </button>
          {isPopulated && (
            <button
              onClick={handleCopyJson}
              className="flex items-center gap-1.5 px-3 py-1.5 bg-slate-800 hover:bg-slate-700 text-slate-200 rounded-lg text-xs font-semibold transition-all border border-slate-700 cursor-pointer active:scale-95"
              title="Copy parsed JSON to clipboard"
            >
              {copied ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
              <span>{copied ? 'Copied' : 'Copy JSON'}</span>
            </button>
          )}
        </div>
      </div>

      {/* Navigation Tabs */}
      <div className="flex items-center gap-1 px-4 py-2 bg-slate-950/40 border-b border-slate-800/60 overflow-x-auto">
        <button
          onClick={() => setActiveTab('overview')}
          className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-all cursor-pointer flex items-center gap-1.5 ${
            activeTab === 'overview'
              ? 'bg-indigo-600/20 text-indigo-300 border border-indigo-500/30'
              : 'text-slate-400 hover:text-slate-200 hover:bg-slate-800/50'
          }`}
        >
          <ShieldCheck className="w-3.5 h-3.5" />
          <span>OS & Identity</span>
        </button>
        <button
          onClick={() => setActiveTab('hardware')}
          className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-all cursor-pointer flex items-center gap-1.5 ${
            activeTab === 'hardware'
              ? 'bg-indigo-600/20 text-indigo-300 border border-indigo-500/30'
              : 'text-slate-400 hover:text-slate-200 hover:bg-slate-800/50'
          }`}
        >
          <Cpu className="w-3.5 h-3.5" />
          <span>Hardware & Specs</span>
        </button>
        <button
          onClick={() => setActiveTab('hotfixes')}
          className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-all cursor-pointer flex items-center gap-1.5 ${
            activeTab === 'hotfixes'
              ? 'bg-indigo-600/20 text-indigo-300 border border-indigo-500/30'
              : 'text-slate-400 hover:text-slate-200 hover:bg-slate-800/50'
          }`}
        >
          <Layers className="w-3.5 h-3.5" />
          <span>Hotfixes ({data.hotfixes.length})</span>
        </button>
        <button
          onClick={() => setActiveTab('json')}
          className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-all cursor-pointer flex items-center gap-1.5 ${
            activeTab === 'json'
              ? 'bg-indigo-600/20 text-indigo-300 border border-indigo-500/30'
              : 'text-slate-400 hover:text-slate-200 hover:bg-slate-800/50'
          }`}
        >
          <FileText className="w-3.5 h-3.5" />
          <span>JSON Model</span>
        </button>
        <button
          onClick={() => setActiveTab('paste')}
          className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-all cursor-pointer flex items-center gap-1.5 ml-auto ${
            activeTab === 'paste'
              ? 'bg-indigo-600/20 text-indigo-300 border border-indigo-500/30'
              : 'text-slate-400 hover:text-slate-200 hover:bg-slate-800/50'
          }`}
        >
          <Terminal className="w-3.5 h-3.5" />
          <span>Paste Output</span>
        </button>
      </div>

      {/* Error Banner */}
      {errorMessage && (
        <div className="mx-4 mt-3 p-3 bg-red-500/10 border border-red-500/30 rounded-xl flex items-center gap-2.5 text-xs text-red-300">
          <AlertCircle className="w-4 h-4 shrink-0 text-red-400" />
          <span>{errorMessage}</span>
        </div>
      )}

      {/* Tab Contents */}
      <div className="p-5 flex-1 overflow-y-auto max-h-[500px]">
        {activeTab === 'overview' && (
          <div className="space-y-4">
            {/* Primary Disambiguation Hero Banner */}
            <div className="p-4 bg-gradient-to-br from-slate-950 to-slate-900 border border-slate-800 rounded-xl">
              <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
                <span className="text-[11px] font-mono uppercase text-indigo-400 font-bold tracking-wider">
                  OS Disambiguation & Granular Metadata
                </span>
                <span className="text-[10px] font-mono px-2 py-0.5 bg-slate-800 text-slate-300 rounded border border-slate-700">
                  Kernel Build: {norm.buildNumber || 'Unknown'}
                </span>
              </div>
              <h3 className="text-base font-bold text-white mb-1">
                {norm.displayName || 'No systeminfo data available. Click "Live Scan" or paste output.'}
              </h3>
              <p className="text-xs text-slate-400 mb-3">
                Raw OS Name: <span className="font-mono text-slate-300">{data.osName || 'N/A'}</span> • Raw Version: <span className="font-mono text-slate-300">{data.osVersion || 'N/A'}</span>
              </p>

              {/* Version Prevention Feature Check */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-3 border-t border-slate-800/80 text-xs">
                <div className="bg-slate-950/60 p-2 rounded-lg border border-slate-800/60">
                  <span className="text-[10px] text-slate-500 block">Identified OS</span>
                  <span className={`font-bold ${norm.isWindows11 ? 'text-sky-400' : 'text-blue-400'}`}>
                    {norm.normalizedOsName}
                  </span>
                </div>
                <div className="bg-slate-950/60 p-2 rounded-lg border border-slate-800/60">
                  <span className="text-[10px] text-slate-500 block">Release Branch</span>
                  <span className="font-bold text-slate-200">{norm.releaseName}</span>
                </div>
                <div className="bg-slate-950/60 p-2 rounded-lg border border-slate-800/60">
                  <span className="text-[10px] text-slate-500 block">Edition</span>
                  <span className="font-bold text-indigo-300">{norm.edition}</span>
                </div>
                <div className="bg-slate-950/60 p-2 rounded-lg border border-slate-800/60">
                  <span className="text-[10px] text-slate-500 block">Architecture</span>
                  <span className="font-bold text-emerald-300">{norm.architecture}</span>
                </div>
              </div>
            </div>

            {/* General Identity Grid */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <div className="p-3 bg-slate-950/50 border border-slate-800/60 rounded-xl space-y-2">
                <div className="flex items-center gap-2 text-indigo-400 font-semibold mb-1">
                  <Server className="w-3.5 h-3.5" />
                  <span>Host & System Identity</span>
                </div>
                <div className="flex justify-between py-1 border-b border-slate-800/40">
                  <span className="text-slate-400">Host Name:</span>
                  <span className="font-mono text-white">{data.hostName || 'N/A'}</span>
                </div>
                <div className="flex justify-between py-1 border-b border-slate-800/40">
                  <span className="text-slate-400">System Model:</span>
                  <span className="text-slate-200 text-right">{data.systemModel || 'N/A'}</span>
                </div>
                <div className="flex justify-between py-1 border-b border-slate-800/40">
                  <span className="text-slate-400">Manufacturer:</span>
                  <span className="text-slate-200 text-right">{data.systemManufacturer || 'N/A'}</span>
                </div>
                <div className="flex justify-between py-1">
                  <span className="text-slate-400">Domain / Group:</span>
                  <span className="text-slate-200">{data.domain || 'WORKGROUP'}</span>
                </div>
              </div>

              <div className="p-3 bg-slate-950/50 border border-slate-800/60 rounded-xl space-y-2">
                <div className="flex items-center gap-2 text-indigo-400 font-semibold mb-1">
                  <Clock className="w-3.5 h-3.5" />
                  <span>Timestamps & Licensing</span>
                </div>
                <div className="flex justify-between py-1 border-b border-slate-800/40">
                  <span className="text-slate-400">Installed Date:</span>
                  <span className="text-slate-200">{data.originalInstallDate || 'N/A'}</span>
                </div>
                <div className="flex justify-between py-1 border-b border-slate-800/40">
                  <span className="text-slate-400">System Boot Time:</span>
                  <span className="text-slate-200">{data.systemBootTime || 'N/A'}</span>
                </div>
                <div className="flex justify-between py-1 border-b border-slate-800/40">
                  <span className="text-slate-400">Registered Owner:</span>
                  <span className="text-slate-200">{data.registeredOwner || 'N/A'}</span>
                </div>
                <div className="flex justify-between py-1">
                  <span className="text-slate-400">Product ID:</span>
                  <span className="font-mono text-slate-300 text-[11px]">{data.productId || 'N/A'}</span>
                </div>
              </div>
            </div>
          </div>
        )}

        {activeTab === 'hardware' && (
          <div className="space-y-4 text-xs">
            {/* Memory Utilization */}
            <div className="p-4 bg-slate-950/50 border border-slate-800/60 rounded-xl">
              <div className="flex items-center justify-between mb-2">
                <div className="flex items-center gap-2 text-emerald-400 font-semibold">
                  <HardDrive className="w-3.5 h-3.5" />
                  <span>Physical & Virtual Memory</span>
                </div>
                <span className="text-[11px] font-mono text-slate-400">
                  Total RAM: {data.totalPhysicalMemoryMb ? `${(data.totalPhysicalMemoryMb / 1024).toFixed(1)} GB (${data.totalPhysicalMemoryMb.toLocaleString()} MB)` : 'N/A'}
                </span>
              </div>

              {data.totalPhysicalMemoryMb > 0 && (
                <div className="w-full bg-slate-800 h-2.5 rounded-full overflow-hidden mb-3">
                  <div
                    className="bg-gradient-to-r from-emerald-500 to-indigo-500 h-full rounded-full transition-all"
                    style={{
                      width: `${Math.min(100, Math.max(0, ((data.totalPhysicalMemoryMb - data.availablePhysicalMemoryMb) / data.totalPhysicalMemoryMb) * 100))}%`
                    }}
                  />
                </div>
              )}

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-1 text-[11px]">
                <div className="bg-slate-900 p-2 rounded border border-slate-800">
                  <span className="text-slate-500 block">Available RAM</span>
                  <span className="font-bold text-emerald-400">{data.availablePhysicalMemoryMb ? `${data.availablePhysicalMemoryMb.toLocaleString()} MB` : 'N/A'}</span>
                </div>
                <div className="bg-slate-900 p-2 rounded border border-slate-800">
                  <span className="text-slate-500 block">Virtual Max Size</span>
                  <span className="font-bold text-slate-300">{data.virtualMemoryMaxMb ? `${data.virtualMemoryMaxMb.toLocaleString()} MB` : 'N/A'}</span>
                </div>
                <div className="bg-slate-900 p-2 rounded border border-slate-800">
                  <span className="text-slate-500 block">Virtual In Use</span>
                  <span className="font-bold text-amber-400">{data.virtualMemoryInUseMb ? `${data.virtualMemoryInUseMb.toLocaleString()} MB` : 'N/A'}</span>
                </div>
                <div className="bg-slate-900 p-2 rounded border border-slate-800">
                  <span className="text-slate-500 block">Pagefile Path</span>
                  <span className="font-mono text-slate-300 truncate block" title={data.pageFileLocations.join(', ')}>
                    {data.pageFileLocations[0] || 'C:\\pagefile.sys'}
                  </span>
                </div>
              </div>
            </div>

            {/* Processor(s) */}
            <div className="p-4 bg-slate-950/50 border border-slate-800/60 rounded-xl">
              <div className="flex items-center gap-2 text-indigo-400 font-semibold mb-2">
                <Cpu className="w-3.5 h-3.5" />
                <span>Processor(s) [{data.processors.length}]</span>
              </div>
              {data.processors.length > 0 ? (
                <div className="space-y-1.5">
                  {data.processors.map((proc, i) => (
                    <div key={i} className="p-2 bg-slate-900 border border-slate-800/80 rounded font-mono text-[11px] text-slate-300">
                      {proc}
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-slate-500 italic">No processor details available.</p>
              )}
            </div>

            {/* BIOS & Motherboard */}
            <div className="p-4 bg-slate-950/50 border border-slate-800/60 rounded-xl space-y-2">
              <span className="text-indigo-400 font-semibold block mb-1">Firmware & System Paths</span>
              <div className="flex justify-between py-1 border-b border-slate-800/40">
                <span className="text-slate-400">BIOS Version:</span>
                <span className="text-slate-200 text-right">{data.biosVersion || 'N/A'}</span>
              </div>
              <div className="flex justify-between py-1 border-b border-slate-800/40">
                <span className="text-slate-400">Windows Directory:</span>
                <span className="font-mono text-slate-200">{data.windowsDirectory}</span>
              </div>
              <div className="flex justify-between py-1">
                <span className="text-slate-400">Boot Device:</span>
                <span className="font-mono text-slate-300">{data.bootDevice || 'N/A'}</span>
              </div>
            </div>
          </div>
        )}

        {activeTab === 'hotfixes' && (
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-xs text-slate-400 font-mono">
                Total Installed Updates: <strong className="text-white">{data.hotfixes.length}</strong>
              </span>
              {data.hotfixes.length > 0 && (
                <button
                  onClick={() => {
                    navigator.clipboard.writeText(data.hotfixes.join('\n'));
                    setCopied(true);
                    setTimeout(() => setCopied(false), 2000);
                  }}
                  className="px-2.5 py-1 text-[11px] bg-slate-800 hover:bg-slate-700 text-slate-300 rounded border border-slate-700 cursor-pointer"
                >
                  {copied ? 'Copied List' : 'Copy All KBs'}
                </button>
              )}
            </div>

            {data.hotfixes.length > 0 ? (
              <div className="flex flex-wrap gap-2 max-h-[360px] overflow-y-auto p-1">
                {data.hotfixes.map((kb, idx) => (
                  <span
                    key={idx}
                    className="px-2.5 py-1 bg-slate-950 border border-slate-800 hover:border-indigo-500/50 text-indigo-300 rounded-lg text-xs font-mono font-medium transition-colors cursor-pointer"
                    title="Click to copy KB ID"
                    onClick={() => navigator.clipboard.writeText(kb)}
                  >
                    {kb}
                  </span>
                ))}
              </div>
            ) : (
              <div className="p-8 text-center text-slate-500 text-xs">
                No hotfixes detected or scan has not been performed yet.
              </div>
            )}
          </div>
        )}

        {activeTab === 'json' && (
          <div className="relative">
            <pre className="p-4 bg-slate-950 border border-slate-800 rounded-xl text-[11px] font-mono text-emerald-400 overflow-x-auto max-h-[420px]">
              {JSON.stringify(data, null, 2)}
            </pre>
          </div>
        )}

        {activeTab === 'paste' && (
          <div className="space-y-3">
            <p className="text-xs text-slate-400">
              Paste the console output of <code className="text-indigo-300 font-mono">systeminfo</code> (English or Korean, or CSV) below to parse and verify the structured JSON model:
            </p>
            <textarea
              value={rawText}
              onChange={(e) => setRawText(e.target.value)}
              placeholder="Paste systeminfo output here... e.g.&#10;Host Name: DESKTOP-ABC&#10;OS Name: Microsoft Windows 11 Pro&#10;OS Version: 10.0.26100 N/A Build 26100..."
              className="w-full h-56 p-3 bg-slate-950 border border-slate-800 rounded-xl text-xs font-mono text-slate-200 focus:outline-none focus:border-indigo-500"
            />
            <div className="flex justify-end gap-2">
              <button
                onClick={() => setRawText('')}
                className="px-3 py-1.5 bg-slate-800 hover:bg-slate-700 text-slate-300 rounded-lg text-xs font-medium cursor-pointer"
              >
                Clear
              </button>
              <button
                onClick={handleParsePastedText}
                className="px-4 py-1.5 bg-indigo-600 hover:bg-indigo-500 text-white rounded-lg text-xs font-bold transition-all shadow-md shadow-indigo-600/20 cursor-pointer"
              >
                Parse into JSON Object
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
