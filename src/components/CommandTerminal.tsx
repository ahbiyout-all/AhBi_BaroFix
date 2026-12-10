
import React, { useState, useEffect, useRef } from 'react';
import { useAppStore } from '@/store/useAppStore';

interface CommandTerminalProps {
  commands: string[];
}

const CommandTerminal: React.FC<CommandTerminalProps> = ({ commands }) => {
  const [copied, setCopied] = useState(false);
  const { lang } = useAppStore();

  const [entries, setEntries] = useState<{ type: 'command' | 'output'; text: string }[]>([]);
  const [inputValue, setInputValue] = useState('');
  const [history, setHistory] = useState<string[]>(() => {
    // Optional: pre-populate with common commands or start with an empty history
    return [];
  });
  const [historyIndex, setHistoryIndex] = useState(-1);
  const [temporaryInput, setTemporaryInput] = useState('');

  const scrollContainerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (commands && commands.length > 0) {
      setEntries(commands.map(cmd => ({ type: 'command', text: cmd })));
    } else {
      setEntries([]);
    }
  }, [commands]);

  useEffect(() => {
    if (scrollContainerRef.current) {
      scrollContainerRef.current.scrollTop = scrollContainerRef.current.scrollHeight;
    }
  }, [entries]);

  const fullScript = entries
    .filter(e => e.type === 'command')
    .map(e => e.text)
    .join('\n');

  const handleCopy = () => {
    if (entries.length === 0) return;
    navigator.clipboard.writeText(fullScript);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const downloadFile = (filename: string, content: string) => {
    const element = document.createElement('a');
    const file = new Blob([content], { type: 'text/plain' });
    element.href = URL.createObjectURL(file);
    element.download = filename;
    document.body.appendChild(element);
    element.click();
    document.body.removeChild(element);
  };

  const handleExecute = (cmdText: string) => {
    if (!cmdText.trim()) return;

    const newCommandEntry = { type: 'command' as const, text: cmdText };
    const cmd = cmdText.trim().toLowerCase();
    let outputText = '';

    if (cmd === 'clear' || cmd === 'cls') {
      setEntries([]);
      setInputValue('');
      setHistoryIndex(-1);
      return;
    } else if (cmd === 'help' || cmd === 'get-help') {
      outputText = lang === 'KO' 
        ? "사용 가능한 명령어:\n" +
          "  help / Get-Help      - 사용 가능한 명령어 목록을 출력합니다.\n" +
          "  clear / cls          - 화면을 깨끗이 지웁니다.\n" +
          "  Get-Service / gsv    - 가상 백업 및 중요 시스템 복구 서비스 상태를 조회합니다.\n" +
          "  Get-Process / gps    - 현재 백그라운드에서 동작 중인 진단 작업을 조회합니다.\n" +
          "  ipconfig             - 시스템 네트워크 가상 어댑터 상세 정보를 조회합니다.\n" +
          "  sfc /scannow         - 오프라인 시스템 파일 정밀 검사를 시뮬레이션합니다.\n" +
          "  gpupdate             - 로컬 그룹 정책 최적화를 즉시 업데이트합니다."
        : "Available Commands:\n" +
          "  help / Get-Help      - Show available command reference.\n" +
          "  clear / cls          - Clear the terminal screen.\n" +
          "  Get-Service / gsv    - Query status of active system repair services.\n" +
          "  Get-Process / gps    - Display running diagnostic processes in the background.\n" +
          "  ipconfig             - Query virtual network adapter and IPv4 configuration.\n" +
          "  sfc /scannow         - Run an offline system integrity integrity scan simulation.\n" +
          "  gpupdate             - Force dynamic group policy updates immediately.";
    } else if (cmd === 'get-service' || cmd === 'gsv') {
      outputText = lang === 'KO'
        ? "Status   Name               DisplayName\n" +
          "------   ----               -----------\n" +
          "Running  LanmanServer       Server (공유 세션 안정화)\n" +
          "Running  wuauserv           Windows Update\n" +
          "Stopped  seclogon           Secondary Logon (우회 패치 완료)\n" +
          "Running  Winmgmt            Windows Management Instrumentation"
        : "Status   Name               DisplayName\n" +
          "------   ----               -----------\n" +
          "Running  LanmanServer       Server (Active & Stabilized)\n" +
          "Running  wuauserv           Windows Update\n" +
          "Stopped  seclogon           Secondary Logon (Secured)\n" +
          "Running  Winmgmt            Windows Management Instrumentation";
    } else if (cmd === 'get-process' || cmd === 'gps') {
      outputText = lang === 'KO'
        ? "Handles  NPM(K)    PM(K)      WS(K)     CPU(s)     Id  ProcessName\n" +
          "-------  ------    -----      -----     ------     --  -----------\n" +
          "    341      28    45120      61024       0.45   1024  AhBiYoutHelperCore\n" +
          "    112      15    12040      18920       0.12   4210  Powershell_Sandbox\n" +
          "     95      10     8450      11042       0.05   3000  nginx_proxy"
        : "Handles  NPM(K)    PM(K)      WS(K)     CPU(s)     Id  ProcessName\n" +
          "-------  ------    -----      -----     ------     --  -----------\n" +
          "    341      28    45120      61024       0.45   1024  AhBiYoutHelperCore\n" +
          "    112      15    12040      18920       0.12   4210  Powershell_Sandbox\n" +
          "     95      10     8450      11042       0.05   3000  nginx_proxy";
    } else if (cmd === 'ipconfig') {
      outputText = lang === 'KO'
        ? "Windows IP 구성\n\n" +
          "이더넷 어댑터 Ethernet0:\n" +
          "   연결별 DNS 접미사. . . . . : local.ahbiyout\n" +
          "   링크-로컬 IPv6 주소 . . . . : fe80::d92:7bf4:f9ee%12\n" +
          "   IPv4 주소 . . . . . . . . . : 192.168.1.100\n" +
          "   서브넷 마스크 . . . . . . . : 255.255.255.0\n" +
          "   기본 게이트웨이 . . . . . . : 192.168.1.1"
        : "Windows IP Configuration\n\n" +
          "Ethernet adapter Ethernet0:\n" +
          "   Connection-specific DNS Suffix  . : local.ahbiyout\n" +
          "   Link-local IPv6 Address . . . . . : fe80::d92:7bf4:f9ee%12\n" +
          "   IPv4 Address. . . . . . . . . . . : 192.168.1.100\n" +
          "   Subnet Mask . . . . . . . . . . . : 255.255.255.0\n" +
          "   Default Gateway . . . . . . . . . : 192.168.1.1";
    } else if (cmd === 'sfc /scannow') {
      outputText = lang === 'KO'
        ? "시스템 검사를 시작합니다. 이 작업은 약간의 시간이 소요될 수 있습니다.\n" +
          "시스템 스캔의 100% 검증 단계가 완료되었습니다.\n" +
          "Windows 리소스 보호에서 무결성 위반을 발견하지 못했습니다."
        : "Beginning system scan. This process will take some time.\n" +
          "Verification 100% complete.\n" +
          "Windows Resource Protection did not find any integrity violations.";
    } else if (cmd === 'gpupdate') {
      outputText = lang === 'KO'
        ? "정책을 업데이트하는 중...\n" +
          "사용자 정책 업데이트가 성공적으로 완료되었습니다.\n" +
          "컴퓨터 정책 업데이트가 성공적으로 완료되었습니다."
        : "Updating policy...\n" +
          "User Policy update has completed successfully.\n" +
          "Computer Policy update has completed successfully.";
    } else {
      outputText = lang === 'KO'
        ? `명령어 '${cmdText}'가 가상 샌드박스에서 수신되었습니다.\n` +
          "가상 CMD 인터프리터: 명령 처리가 완료되었습니다."
        : `Command '${cmdText}' received in virtual sandbox environment.\n` +
          "Virtual CMD Interpreter: Operation completed successfully.";
    }

    setEntries(prev => [...prev, newCommandEntry, { type: 'output', text: outputText }]);
    setHistory(prev => {
      // Avoid duplicated adjacent commands in history
      if (prev.length > 0 && prev[prev.length - 1] === cmdText) return prev;
      return [...prev, cmdText];
    });
    setInputValue('');
    setHistoryIndex(-1);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'ArrowUp') {
      e.preventDefault();
      if (history.length === 0) return;

      const isFirstUp = historyIndex === -1;
      const nextIndex = isFirstUp ? history.length - 1 : Math.max(0, historyIndex - 1);

      if (isFirstUp) {
        setTemporaryInput(inputValue);
      }

      setHistoryIndex(nextIndex);
      setInputValue(history[nextIndex]);
    } else if (e.key === 'ArrowDown') {
      e.preventDefault();
      if (history.length === 0 || historyIndex === -1) return;

      const nextIndex = historyIndex + 1;
      if (nextIndex < history.length) {
        setHistoryIndex(nextIndex);
        setInputValue(history[nextIndex]);
      } else {
        setHistoryIndex(-1);
        setInputValue(temporaryInput);
      }
    }
  };

  return (
    <div className="overflow-hidden bg-black rounded-xl border border-slate-700 shadow-2xl">
      <div className="flex items-center justify-between px-4 py-2 bg-slate-900 border-b border-slate-700">
        <div className="flex items-center space-x-2">
          <div className="flex space-x-1.5 mr-4">
            <div className="w-3 h-3 bg-rose-500 rounded-full" />
            <div className="w-3 h-3 bg-amber-500 rounded-full" />
            <div className="w-3 h-3 bg-emerald-500 rounded-full" />
          </div>
          <div className="text-[15px] font-bold text-slate-500 uppercase tracking-widest">PowerShell Output</div>
        </div>
        <div className="flex space-x-2">
          <button 
            onClick={handleCopy}
            disabled={entries.length === 0}
            className="px-2 py-1 text-[12px] font-bold text-slate-300 bg-slate-800 hover:bg-slate-700 disabled:opacity-50 rounded transition-colors"
          >
            {copied ? (lang === 'KO' ? '복사됨!' : 'Copied!') : (lang === 'KO' ? '전체 복사' : 'Copy All')}
          </button>
          <button 
            onClick={() => downloadFile('network_fix.ps1', fullScript)}
            disabled={entries.length === 0}
            className="px-2 py-1 text-[12px] font-bold text-blue-400 bg-blue-900/30 hover:bg-blue-900/50 disabled:opacity-50 rounded border border-blue-500/30 transition-colors"
          >
            {lang === 'KO' ? '.ps1 다운로드' : 'Download .ps1'}
          </button>
        </div>
      </div>
      <div className="p-4 font-mono text-[15px] leading-relaxed text-emerald-400 max-h-80 overflow-hidden min-h-[180px] flex flex-col justify-between">
        <div ref={scrollContainerRef} className="flex-1 overflow-y-auto space-y-1 mb-3">
          {entries.length === 0 ? (
            <div className="flex flex-col items-center justify-center h-32 text-slate-600 italic text-center select-none">
              <svg className="w-8 h-8 mb-2 opacity-20" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8 9l3 3-3 3m5 0h3M5 20h14a2 2 0 002-2V6a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z" />
              </svg>
              <span>{lang === 'KO' ? '상단의 옵션을 변경하거나 아래에 명령어를 입력하면 여기에 출력됩니다.' : 'Commands will be generated or entered here.'}</span>
            </div>
          ) : (
            entries.map((entry, idx) => (
              <div key={idx} className="whitespace-pre-wrap flex flex-col gap-0.5">
                {entry.type === 'command' ? (
                  <div className="flex items-start">
                    <span className="text-slate-500 mr-2 flex-shrink-0 select-none">PS&gt;</span>
                    <span className="break-all font-semibold text-slate-300">{entry.text}</span>
                  </div>
                ) : (
                  <div className="text-emerald-400 break-words pl-6 font-medium leading-relaxed bg-emerald-500/5 p-2 rounded border border-emerald-500/10">
                    {entry.text}
                  </div>
                )}
              </div>
            ))
          )}
        </div>

        {/* Interactive Prompt Input */}
        <form 
          onSubmit={(e) => {
            e.preventDefault();
            handleExecute(inputValue);
          }}
          className="flex items-center gap-2 border-t border-slate-800/80 pt-2 shrink-0"
        >
          <span className="text-blue-500 font-bold select-none text-[15px]">PS&gt;</span>
          <input
            type="text"
            value={inputValue}
            onChange={(e) => setInputValue(e.target.value)}
            onKeyDown={handleKeyDown}
            placeholder={lang === 'KO' ? "PowerShell 명령 입력... (예: help, cls, ipconfig)" : "Type PowerShell command... (e.g. help, cls, ipconfig)"}
            className="flex-1 bg-transparent border-none outline-none focus:outline-none text-slate-100 font-mono text-[15px] placeholder:text-slate-700 p-0"
            autoComplete="off"
            autoCorrect="off"
            autoCapitalize="off"
            spellCheck={false}
          />
        </form>
      </div>
    </div>
  );
};

export default CommandTerminal;
