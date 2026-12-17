import { useAppStore } from '@/store/useAppStore';

// Helper to safely escape HTML to prevent XSS
const escapeHtml = (str: string): string => {
  if (!str) return '';
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;');
};

let previousFocus: HTMLElement | null = null;

export const AppDialog = {
  _cleanup: () => {
    const existing = document.getElementById('app-dialog-root');
    if (existing) {
      existing.remove();
    }
    // Restore focus to original element after closing
    if (previousFocus && typeof previousFocus.focus === 'function') {
      try { 
        previousFocus.focus(); 
      } catch (e) {
        // Ignore focus errors
      }
    }
    previousFocus = null;
  },

  _init: (): HTMLDivElement => {
    AppDialog._cleanup();
    previousFocus = document.activeElement as HTMLElement | null;
    const root = document.createElement('div');
    root.id = 'app-dialog-root';
    // Solid dark background, minimal animation
    root.className = 'fixed inset-0 z-[99999] flex items-center justify-center p-4 bg-slate-950 font-sans animate-fade-in';
    return root;
  },

  /**
   * Application Alert Dialog
   * Bypasses React rendering and heavy CSS for high performance.
   */
  alert: async (message: string, title?: string): Promise<void> => {
    return new Promise((resolve) => {
      const lang = useAppStore.getState().lang;
      const root = AppDialog._init();
      root.innerHTML = `
        <div role="dialog" aria-modal="true" class="bg-slate-900 border-2 border-blue-500/50 rounded-xl w-full max-w-sm overflow-hidden flex flex-col shadow-2xl animate-winpe-zoom">
          <div class="px-5 py-3 bg-slate-800 border-b border-slate-700 font-bold text-white text-[14px] flex items-center gap-2">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" class="text-blue-400"><circle cx="12" cy="12" r="10"></circle><line x1="12" y1="8" x2="12" y2="12"></line><line x1="12" y1="16" x2="12.01" y2="16"></line></svg>
            ${escapeHtml(title || (lang === 'KO' ? '알림' : 'Alert'))}
          </div>
          <div class="p-5 text-slate-200 text-[13px] whitespace-pre-wrap leading-relaxed" style="word-break: keep-all;">${escapeHtml(message)}</div>
          <div class="p-4 bg-[#0f172a] border-t border-slate-800 flex justify-end">
            <button id="wp-alert-btn" class="px-6 py-2.5 bg-blue-600 hover:bg-blue-500 text-white rounded-lg text-[12px] font-bold focus:outline-none focus:ring-2 focus:ring-blue-500">
              ${lang === 'KO' ? '확인' : 'OK'}
            </button>
          </div>
        </div>
      `;
      document.body.appendChild(root);
      
      const cleanup = () => {
        AppDialog._cleanup();
        resolve();
      };

      const btn = document.getElementById('wp-alert-btn');
      if (btn) {
        btn.focus();
        btn.onclick = cleanup;
      }

      root.onkeydown = (e) => {
        if (e.key === 'Enter' || e.key === 'Escape' || e.key === ' ') {
          e.preventDefault();
          cleanup();
        }
      };
      // To listen for keydown events reliably, root needs tabindex
      root.tabIndex = -1;
      root.focus();
      btn?.focus(); // Re-focus button
    });
  },

  /**
   * WinPE-optimized Confirm Dialog
   */
  confirm: async (message: string, title?: string): Promise<boolean> => {
    return new Promise((resolve) => {
      const lang = useAppStore.getState().lang;
      const root = AppDialog._init();
      root.innerHTML = `
        <div role="dialog" aria-modal="true" class="bg-slate-900 border-2 border-amber-500/50 rounded-xl w-full max-w-sm overflow-hidden flex flex-col shadow-2xl animate-winpe-zoom">
          <div class="px-5 py-3 bg-slate-800 border-b border-slate-700 font-bold text-white text-[14px] flex items-center gap-2">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" class="text-amber-400"><path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"></path><line x1="12" y1="9" x2="12" y2="13"></line><line x1="12" y1="17" x2="12.01" y2="17"></line></svg>
            ${escapeHtml(title || (lang === 'KO' ? '확인' : 'Confirm'))}
          </div>
          <div class="p-5 text-slate-200 text-[13px] whitespace-pre-wrap leading-relaxed" style="word-break: keep-all;">${escapeHtml(message)}</div>
          <div class="p-4 bg-[#0f172a] border-t border-slate-800 flex justify-end gap-3">
            <button id="wp-confirm-no" class="px-5 py-2.5 bg-slate-700 hover:bg-slate-600 text-white rounded-lg text-[12px] font-bold focus:outline-none focus:ring-2 focus:ring-slate-500">
              ${lang === 'KO' ? '아니오' : 'No'}
            </button>
            <button id="wp-confirm-yes" class="px-5 py-2.5 bg-amber-600 hover:bg-amber-500 text-white rounded-lg text-[12px] font-bold focus:outline-none focus:ring-2 focus:ring-amber-500">
              ${lang === 'KO' ? '예' : 'Yes'}
            </button>
          </div>
        </div>
      `;
      document.body.appendChild(root);
      
      const cleanup = (result: boolean) => {
        AppDialog._cleanup();
        resolve(result);
      };

      const btnYes = document.getElementById('wp-confirm-yes');
      const btnNo = document.getElementById('wp-confirm-no');
      
      if (btnYes) btnYes.onclick = () => cleanup(true);
      if (btnNo) btnNo.onclick = () => cleanup(false);

      root.onkeydown = (e) => {
        if (e.key === 'Escape') {
          e.preventDefault();
          cleanup(false);
        } else if (e.key === 'Enter') {
          // If focus is specifically on NO, don't execute YES
          if (document.activeElement === btnNo) {
            e.preventDefault();
            cleanup(false);
          } else {
            e.preventDefault();
            cleanup(true);
          }
        }
      };

      root.tabIndex = -1;
      root.focus();
      btnNo?.focus(); // Default to No to prevent accidental clicks
    });
  },

  /**
   * WinPE-optimized Prompt Dialog
   */
  prompt: async (message: string, defaultValue: string = '', title?: string): Promise<string | null> => {
    return new Promise((resolve) => {
      const lang = useAppStore.getState().lang;
      const root = AppDialog._init();
      root.innerHTML = `
        <div role="dialog" aria-modal="true" class="bg-slate-900 border-2 border-indigo-500/50 rounded-xl w-full max-w-sm overflow-hidden flex flex-col shadow-2xl animate-winpe-zoom">
          <div class="px-5 py-3 bg-slate-800 border-b border-slate-700 font-bold text-white text-[14px] flex items-center gap-2">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" class="text-indigo-400"><path d="M12 20h9"></path><path d="M16.5 3.5a2.121 2.121 0 0 1 3 3L7 19l-4 1 1-4L16.5 3.5z"></path></svg>
            ${escapeHtml(title || (lang === 'KO' ? '입력' : 'Prompt'))}
          </div>
          <div class="p-5 flex flex-col gap-3">
            <label for="wp-prompt-input" class="text-slate-200 text-[13px] whitespace-pre-wrap leading-relaxed" style="word-break: keep-all;">${escapeHtml(message)}</label>
            <input type="text" id="wp-prompt-input" value="${escapeHtml(defaultValue)}" class="w-full bg-slate-950 border border-slate-700 rounded font-mono text-white px-3 py-2.5 text-[13px] focus:outline-none focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500" autocomplete="off" spellcheck="false" />
          </div>
          <div class="p-4 bg-[#0f172a] border-t border-slate-800 flex justify-end gap-3">
            <button id="wp-prompt-cancel" class="px-5 py-2.5 bg-slate-700 hover:bg-slate-600 text-white rounded-lg text-[12px] font-bold focus:outline-none focus:ring-2 focus:ring-slate-500">
              ${lang === 'KO' ? '취소' : 'Cancel'}
            </button>
            <button id="wp-prompt-ok" class="px-5 py-2.5 bg-indigo-600 hover:bg-indigo-500 text-white rounded-lg text-[12px] font-bold focus:outline-none focus:ring-2 focus:ring-indigo-500">
              ${lang === 'KO' ? '확인' : 'OK'}
            </button>
          </div>
        </div>
      `;
      document.body.appendChild(root);
      
      const cleanup = (result: string | null) => {
        AppDialog._cleanup();
        resolve(result);
      };

      const input = document.getElementById('wp-prompt-input') as HTMLInputElement;
      const btnOk = document.getElementById('wp-prompt-ok');
      const btnCancel = document.getElementById('wp-prompt-cancel');
      
      if (btnOk) btnOk.onclick = () => cleanup(input?.value || '');
      if (btnCancel) btnCancel.onclick = () => cleanup(null);

      root.onkeydown = (e) => {
        if (e.key === 'Escape') {
          e.preventDefault();
          cleanup(null);
        } else if (e.key === 'Enter') {
          e.preventDefault();
          cleanup(input?.value || '');
        }
      };

      root.tabIndex = -1;
      root.focus();
      
      if (input) {
        input.focus();
        input.selectionStart = input.selectionEnd = input.value.length;
      }
    });
  },

  /**
   * Browser-simulated Web File/Folder Explorer Dialog
   */
  explorer: async (options: {
    title?: string;
    defaultPath?: string;
    properties?: string[];
    filters?: { name: string; extensions: string[] }[];
    isSave?: boolean;
  }): Promise<{ canceled: boolean; filePath?: string; filePaths?: string[] }> => {
    return new Promise((resolve) => {
      const lang = useAppStore.getState().lang;
      const isDirectoryOnly = options.properties?.includes('openDirectory') || false;
      const isSaveMode = options.isSave || false;
      const title = options.title || (isDirectoryOnly ? "폴더 선택 / Select Folder" : (isSaveMode ? "다른 이름으로 저장 / Save As" : "파일 열기 / Open File"));
      
      // Setup default mock virtual filesystem
      const mockFs: Record<string, { name: string; type: 'dir' | 'file'; size?: string; date?: string }[]> = {
        'C:': [
          { name: 'Windows', type: 'dir', date: '2026-05-12 14:22' },
          { name: 'Users', type: 'dir', date: '2026-05-12 14:15' },
          { name: 'Program Files', type: 'dir', date: '2026-05-12 15:00' },
          { name: 'AhBiYout_Logs', type: 'dir', date: '2026-06-20 09:30' },
        ],
        'C:\\Windows': [
          { name: 'System32', type: 'dir', date: '2026-05-12 14:23' },
          { name: 'Boot', type: 'dir', date: '2026-05-12 14:22' },
          { name: 'Panther', type: 'dir', date: '2026-05-12 14:20' },
          { name: 'explorer.exe', type: 'file', size: '2.4 MB', date: '2026-05-12 14:22' },
          { name: 'notepad.exe', type: 'file', size: '180 KB', date: '2026-05-12 14:22' },
        ],
        'C:\\Windows\\System32': [
          { name: 'config', type: 'dir', date: '2026-05-12 14:25' },
          { name: 'drivers', type: 'dir', date: '2026-05-12 14:26' },
          { name: 'dism.exe', type: 'file', size: '150 KB', date: '2026-05-12 14:25' },
          { name: 'cmd.exe', type: 'file', size: '280 KB', date: '2026-05-12 14:25' },
        ],
        'C:\\Windows\\System32\\config': [
          { name: 'SOFTWARE', type: 'file', size: '120 MB', date: '2026-06-21 00:10' },
          { name: 'SYSTEM', type: 'file', size: '95 MB', date: '2026-06-21 00:10' },
          { name: 'SAM', type: 'file', size: '48 KB', date: '2026-06-21 00:10' },
        ],
        'C:\\Windows\\System32\\drivers': [
          { name: 'etc', type: 'dir', date: '2026-05-12 14:26' },
        ],
        'C:\\Users': [
          { name: 'Administrator', type: 'dir', date: '2026-05-12 14:15' },
          { name: 'Public', type: 'dir', date: '2026-05-12 14:15' },
        ],
        'C:\\Users\\Administrator': [
          { name: 'Desktop', type: 'dir', date: '2026-05-15 11:20' },
          { name: 'Documents', type: 'dir', date: '2026-05-15 11:20' },
          { name: 'Downloads', type: 'dir', date: '2026-05-15 11:20' },
        ],
        'C:\\Users\\Administrator\\Desktop': [
          { name: 'AhBiYout Helper.lnk', type: 'file', size: '1.2 KB', date: '2026-06-18 10:11' },
        ],
        'C:\\Users\\Administrator\\Documents': [
          { name: 'Manual.pdf', type: 'file', size: '1.8 MB', date: '2026-06-10 16:45' },
        ],
        'C:\\Users\\Administrator\\Downloads': [
          { name: 'ahbiyout_setup.zip', type: 'file', size: '320 MB', date: '2026-06-20 22:15' },
        ],
        'C:\\AhBiYout_Logs': [
          { name: 'boot_diagnostic.log', type: 'file', size: '4 KB', date: '2026-06-21 01:10' },
          { name: 'system_repair_audit.txt', type: 'file', size: '12 KB', date: '2026-06-21 01:15' },
        ],
        'D:': [
          { name: 'Drivers', type: 'dir', date: '2026-06-01 10:30' },
          { name: 'Backups', type: 'dir', date: '2026-06-05 18:00' },
          { name: 'WinImages', type: 'dir', date: '2026-06-01 09:12' },
        ],
        'D:\\Drivers': [
          { name: 'Network', type: 'dir', date: '2026-06-01 10:31' },
          { name: 'Chipset', type: 'dir', date: '2026-06-01 10:32' },
          { name: 'Graphics', type: 'dir', date: '2026-06-01 10:35' },
          { name: 'Audio', type: 'dir', date: '2026-06-01 10:38' },
          { name: 'ethernet.inf', type: 'file', size: '84 KB', date: '2026-05-20 12:00' },
          { name: 'sound_card.inf', type: 'file', size: '125 KB', date: '2026-05-21 13:02' },
        ],
        'D:\\Drivers\\Network': [
          { name: 'rt640x64.inf', type: 'file', size: '110 KB', date: '2026-04-10 09:00' },
          { name: 'rt640x64.sys', type: 'file', size: '1.2 MB', date: '2026-04-10 09:00' },
        ],
        'D:\\Backups': [
          { name: 'BCD_Backup_20260619.bcd', type: 'file', size: '36 KB', date: '2026-06-19 14:02' },
          { name: 'Windows_System_Backup.wim', type: 'file', size: '14.5 GB', date: '2026-06-20 23:40' },
        ],
        'S:': [
          { name: 'EFI', type: 'dir', date: '2026-05-12 14:22' },
        ],
        'S:\\EFI': [
          { name: 'Microsoft', type: 'dir', date: '2026-05-12 14:22' },
          { name: 'Boot', type: 'dir', date: '2026-05-12 14:22' },
        ],
        'S:\\EFI\\Microsoft': [
          { name: 'Boot', type: 'dir', date: '2026-05-12 14:22' },
        ],
        'S:\\EFI\\Microsoft\\Boot': [
          { name: 'BCD', type: 'file', size: '36 KB', date: '2026-06-21 00:05' },
          { name: 'bootmgfw.efi', type: 'file', size: '1.5 MB', date: '2026-05-12 14:22' },
        ],
      };

      // Extract raw drive or parsed path from options
      let currentPath = "C:\\Windows";
      let initialFile = "";

      if (options.defaultPath) {
        let clean = options.defaultPath.replace(/\\+$/, '');
        if (clean.length === 2 && clean.endsWith(':')) {
          currentPath = clean;
        } else if (clean.includes('\\')) {
          const parts = clean.split('\\');
          const last = parts[parts.length - 1];
          if (last.includes('.')) {
            initialFile = last;
            currentPath = parts.slice(0, -1).join('\\');
          } else {
            currentPath = clean;
          }
        } else {
          currentPath = clean || "C:\\Windows";
        }
      }

      // Safeguard path structure
      if (!currentPath || currentPath.trim() === '') {
        currentPath = "C:\\Windows";
      }

      const root = AppDialog._init();
      // Expanded layout dimensions to represent a standard OS-level dialog
      root.className = 'fixed inset-0 z-[99999] flex items-center justify-center p-4 bg-slate-950/80 font-sans backdrop-blur-sm animate-winpe-fade text-white';
      
      let selectedItemName = initialFile || "";
      let sidebarActiveId = currentPath.substring(0, 2).toUpperCase();

      const render = () => {
        // Ensure path ends up in our database
        if (!mockFs[currentPath]) {
          mockFs[currentPath] = [];
        }

        // Filter list based on extensions if applicable
        let items = mockFs[currentPath] || [];
        if (!isDirectoryOnly && options.filters && options.filters.length > 0) {
          const extList = options.filters.flatMap(f => f.extensions.map(e => e.toLowerCase().replace(/^\./, '')));
          if (extList.length > 0) {
            items = items.filter(item => {
              if (item.type === 'dir') return true;
              const parts = item.name.split('.');
              const ext = parts[parts.length - 1]?.toLowerCase();
              return extList.includes(ext);
            });
          }
        }

        root.innerHTML = `
          <div role="dialog" aria-modal="true" class="bg-[#1e293b] border border-slate-700 rounded-xl w-full max-w-3xl h-[480px] overflow-hidden flex flex-col shadow-2xl animate-winpe-zoom">
            <!-- Header bar -->
            <div class="px-5 py-3 h-12 bg-[#0f172a] border-b border-slate-800 flex items-center justify-between font-bold text-[14px]">
              <div class="flex items-center gap-2">
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" class="text-indigo-400"><rect x="3" y="3" width="18" height="18" rx="2" ry="2"></rect><line x1="9" y1="3" x2="9" y2="21"></line></svg>
                <span>${escapeHtml(title)}</span>
              </div>
              <button id="explorer-close" class="text-slate-400 hover:text-white p-1 rounded hover:bg-slate-800 transition-colors">
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><line x1="18" y1="6" x2="6" y2="18"></line><line x1="6" y1="6" x2="18" y2="18"></line></svg>
              </button>
            </div>

            <!-- Toolbar / address bar -->
            <div class="p-2.5 bg-[#1e293b] border-b border-slate-800 flex items-center gap-2 text-[13px]">
              <!-- Nav Buttons -->
              <div class="flex items-center gap-1">
                <button id="explorer-btn-up" class="p-1 px-2 rounded bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white transition-colors" title="${lang === 'KO' ? '상위 폴더 이동' : 'Go Up'}">
                  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><line x1="12" y1="19" x2="12" y2="5"></line><polyline points="5 12 12 5 19 12"></polyline></svg>
                </button>
                <button id="explorer-btn-newfolder" class="p-1 px-2 rounded bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white transition-colors flex items-center gap-1" title="${lang === 'KO' ? '새 폴더 생성' : 'New Folder'}">
                  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" class="text-emerald-400"><path d="M22 19a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5l2 3h9a2 2 0 0 1 2 2z"></path><line x1="12" y1="11" x2="12" y2="17"></line><line x1="9" y1="14" x2="15" y2="14"></line></svg>
                  <span class="text-[11px] font-bold">${lang === 'KO' ? '새 폴더' : 'New Folder'}</span>
                </button>
              </div>

              <!-- Address bar -->
              <div class="flex-1 flex items-center bg-slate-950 border border-slate-700 rounded h-8 overflow-hidden">
                <span class="px-2 text-slate-500 select-none">📁</span>
                <input type="text" id="explorer-address" value="${escapeHtml(currentPath)}" class="flex-1 bg-transparent border-none text-white px-1 font-mono text-[12px] focus:outline-none" />
                <button id="explorer-address-go" class="px-3 h-full bg-slate-800 hover:bg-slate-700 hover:text-white text-slate-300 font-bold text-[11px] transition-all border-l border-slate-700">Go</button>
              </div>
            </div>

            <!-- Content Area (Sidebar & list Grid) -->
            <div class="flex-1 flex min-h-0 bg-[#0f172a]">
              <!-- Sidebar Shortcuts -->
              <div class="w-44 border-r border-slate-800 bg-[#111827] p-2 flex flex-col gap-1 text-[12px] select-none text-slate-300">
                <div class="px-2 py-1 text-slate-500 font-bold text-[10px] uppercase tracking-wider">${lang === 'KO' ? '주요 빠른 가기' : 'QUICK LINKS'}</div>
                <button data-path="C:\\Users\\Administrator\\Desktop" class="explorer-shortcut flex items-center gap-2 px-2.5 py-1.5 rounded hover:bg-slate-800 text-left transition-colors">
                  <span>🖥️</span> <span>${lang === 'KO' ? '바탕 화면' : 'Desktop'}</span>
                </button>
                <button data-path="C:\\Users\\Administrator\\Documents" class="explorer-shortcut flex items-center gap-2 px-2.5 py-1.5 rounded hover:bg-slate-800 text-left transition-colors">
                  <span>📄</span> <span>${lang === 'KO' ? '문서' : 'Documents'}</span>
                </button>
                <button data-path="C:\\Users\\Administrator\\Downloads" class="explorer-shortcut flex items-center gap-2 px-2.5 py-1.5 rounded hover:bg-slate-800 text-left transition-colors">
                  <span>📥</span> <span>${lang === 'KO' ? '다운로드' : 'Downloads'}</span>
                </button>
                
                <div class="px-2 py-1 mt-2 text-slate-500 font-bold text-[10px] uppercase tracking-wider">${lang === 'KO' ? '내 PC 드라이브' : 'THIS PC DRIVES'}</div>
                <button data-path="C:" class="explorer-shortcut ${sidebarActiveId === 'C:' ? 'bg-indigo-600/30 text-indigo-200 border-l-2 border-indigo-500 font-medium' : ''} flex items-center gap-2 px-2.5 py-1.5 rounded hover:bg-slate-800 text-left transition-colors">
                  <span>💾</span> <span>Local OS Disk (C:)</span>
                </button>
                <button data-path="D:" class="explorer-shortcut ${sidebarActiveId === 'D:' ? 'bg-indigo-600/30 text-indigo-200 border-l-2 border-indigo-500 font-medium' : ''} flex items-center gap-2 px-2.5 py-1.5 rounded hover:bg-slate-800 text-left transition-colors">
                  <span>🏷️</span> <span>Backup Drive (D:)</span>
                </button>
                <button data-path="S:" class="explorer-shortcut ${sidebarActiveId === 'S:' ? 'bg-indigo-600/30 text-indigo-200 border-l-2 border-indigo-500 font-medium' : ''} flex items-center gap-2 px-2.5 py-1.5 rounded hover:bg-slate-800 text-left transition-colors">
                  <span>⚙️</span> <span>EFI System (S:)</span>
                </button>
              </div>

              <!-- Main Panel List -->
              <div class="flex-1 flex flex-col min-h-0 bg-[#0b0f19]">
                <!-- Table headers -->
                <div class="grid grid-cols-12 px-4 py-1.5 bg-[#1e293b]/60 border-b border-slate-800 text-[11px] text-slate-400 font-bold select-none">
                  <div class="col-span-6">${lang === 'KO' ? '이름' : 'Name'}</div>
                  <div class="col-span-3 text-right">${lang === 'KO' ? '크기' : 'Size'}</div>
                  <div class="col-span-3 text-right">${lang === 'KO' ? '수정한 날짜' : 'Date Modified'}</div>
                </div>

                <!-- Items Container -->
                <div class="flex-1 overflow-y-auto p-1.5 space-y-[2px]" id="explorer-items-list">
                  ${items.length === 0 ? `
                    <div class="text-center text-slate-500 text-[12px] py-10">${lang === 'KO' ? '이 폴더는 비어 있습니다.' : 'This folder is empty.'}</div>
                  ` : items.map(item => {
                    const isSelected = selectedItemName === item.name;
                    return `
                      <div data-name="${escapeHtml(item.name)}" data-type="${item.type}" class="explorer-item grid grid-cols-12 px-3 py-2 rounded text-[12px] cursor-pointer transition-all select-none ${isSelected ? 'bg-indigo-600/40 text-white font-semibold border-l-4 border-indigo-500' : 'hover:bg-slate-800 text-slate-200'}">
                        <div class="col-span-6 flex items-center gap-2 overflow-hidden truncate">
                          <span>${item.type === 'dir' ? '📁' : '📄'}</span>
                          <span class="truncate">${escapeHtml(item.name)}</span>
                        </div>
                        <div class="col-span-3 text-right text-slate-400 truncate">${item.type === 'dir' ? '-' : escapeHtml(item.size || '')}</div>
                        <div class="col-span-3 text-right text-slate-400 truncate">${escapeHtml(item.date || '')}</div>
                      </div>
                    `;
                  }).join('')}
                </div>
              </div>
            </div>

            <!-- Footer status and confirmation -->
            <div class="p-3 bg-[#0f172a] border-t border-slate-800 flex flex-col gap-2">
              <div class="flex items-center gap-2 text-[12px]">
                <span class="text-slate-400 select-none">${isDirectoryOnly ? (lang === 'KO' ? '선택할 폴더:' : 'Folder:') : (lang === 'KO' ? '파일명:' : 'File name:')}</span>
                <input type="text" id="explorer-selected-input" value="${escapeHtml(selectedItemName)}" ${isDirectoryOnly ? 'disabled class="flex-1 bg-slate-900 border border-slate-800 rounded px-2.5 py-1.5 font-mono text-[12px] text-slate-400 cursor-not-allowed"' : 'class="flex-1 bg-slate-950 border border-slate-700 rounded px-2.5 py-1.5 font-mono text-[12px] text-white focus:outline-none focus:border-indigo-500" autofocus'} />
                
                ${options.filters && options.filters.length > 0 ? `
                  <div class="bg-slate-900/60 text-slate-400 text-[11px] px-2 py-1.5 border border-slate-800 rounded font-mono truncate max-w-[150px]">
                    ${escapeHtml(options.filters[0].name)} (*.${options.filters[0].extensions.map(ext => escapeHtml(ext)).join(', *.')})
                  </div>
                ` : ''}
              </div>

              <div class="flex items-center justify-between mt-1 text-[11px]">
                <div class="text-slate-500">
                  Total ${items.length} items listed
                </div>
                <!-- Selection Actions -->
                <div class="flex justify-end gap-2.5">
                  <button id="explorer-action-cancel" class="px-5 py-2 bg-slate-700 hover:bg-slate-600 text-white rounded font-bold text-[12px] transition-colors">
                    ${lang === 'KO' ? '취소' : 'Cancel'}
                  </button>
                  <button id="explorer-action-submit" class="px-6 py-2 bg-indigo-600 hover:bg-indigo-500 text-white rounded font-bold text-[12px] transition-colors focus:ring-2 focus:ring-indigo-500 focus:outline-none">
                    ${isDirectoryOnly ? (lang === 'KO' ? '폴더 선택' : 'Select Folder') : (isSaveMode ? (lang === 'KO' ? '저장' : 'Save') : (lang === 'KO' ? '열기' : 'Open'))}
                  </button>
                </div>
              </div>
            </div>
          </div>
        `;

        // Wire up close event
        document.getElementById('explorer-close')!.onclick = () => {
          AppDialog._cleanup();
          resolve({ canceled: true, filePaths: [] });
        };

        // Address change Go click
        document.getElementById('explorer-address-go')!.onclick = () => {
          const raw = (document.getElementById('explorer-address') as HTMLInputElement).value;
          navigateTo(raw);
        };

        // Up Directory navigation
        document.getElementById('explorer-btn-up')!.onclick = () => {
          if (currentPath.includes('\\')) {
            const idx = currentPath.lastIndexOf('\\');
            let parent = currentPath.substring(0, idx);
            if (parent.endsWith(':') && parent.length === 2) {
              parent = parent; // Root disk C:
            }
            navigateTo(parent);
          } else {
            // Already at root of drive like C:
            // Do nothing or list PC
          }
        };

        // Create New folder
        document.getElementById('explorer-btn-newfolder')!.onclick = async () => {
          const folderName = await AppDialog.prompt(lang === 'KO' ? "새 폴더의 이름을 입력하십시오:" : "Enter new folder name:", "New Folder");
          if (folderName && folderName.trim()) {
            if (!mockFs[currentPath]) {
              mockFs[currentPath] = [];
            }
            mockFs[currentPath].push({
              name: folderName.trim(),
              type: 'dir',
              date: new Date().toISOString().replace('T', ' ').substring(0, 16)
            });
            render();
          }
        };

        // Address enter key listener
        document.getElementById('explorer-address')!.onkeydown = (e) => {
          if (e.key === 'Enter') {
            const raw = (document.getElementById('explorer-address') as HTMLInputElement).value;
            navigateTo(raw);
          }
        };

        // Selected Input listener
        const selectedInput = document.getElementById('explorer-selected-input') as HTMLInputElement;
        if (selectedInput && !isDirectoryOnly) {
          selectedInput.oninput = (e) => {
            selectedItemName = (e.target as HTMLInputElement).value;
          };
          selectedInput.onkeydown = (e) => {
            if (e.key === 'Enter') {
              submitSelection();
            }
          };
        }

        // Sidebar Shortcut buttons
        const shortcuts = document.getElementsByClassName('explorer-shortcut');
        for (let i = 0; i < shortcuts.length; i++) {
          const btn = shortcuts[i] as HTMLElement;
          btn.onclick = () => {
            const target = btn.getAttribute('data-path') || "C:";
            navigateTo(target);
          };
        }

        // List Grid items event clicks
        const itemRows = document.getElementsByClassName('explorer-item');
        for (let i = 0; i < itemRows.length; i++) {
          const row = itemRows[i] as HTMLElement;
          const name = row.getAttribute('data-name') || "";
          const type = row.getAttribute('data-type') || "";

          row.onclick = () => {
            selectedItemName = name;
            // Update input label
            const input = document.getElementById('explorer-selected-input') as HTMLInputElement;
            if (input && !isDirectoryOnly) {
              input.value = name;
            }
            renderSelectionHighlighted(name);
          };

          row.ondblclick = () => {
            if (type === 'dir') {
              const nextPath = currentPath.endsWith(':') ? `${currentPath}\\${name}` : `${currentPath}\\${name}`;
              selectedItemName = "";
              navigateTo(nextPath);
            } else {
              // File selection submit
              selectedItemName = name;
              submitSelection();
            }
          };
        }

        // Cancel
        document.getElementById('explorer-action-cancel')!.onclick = () => {
          AppDialog._cleanup();
          resolve({ canceled: true, filePaths: [] });
        };

        // Submit
        document.getElementById('explorer-action-submit')!.onclick = () => {
          submitSelection();
        };
      };

      const renderSelectionHighlighted = (name: string) => {
        const itemRows = document.getElementsByClassName('explorer-item');
        for (let i = 0; i < itemRows.length; i++) {
          const row = itemRows[i] as HTMLElement;
          const rName = row.getAttribute('data-name') || "";
          const type = row.getAttribute('data-type') || "";
          
          if (rName === name) {
            row.className = `explorer-item grid grid-cols-12 px-3 py-2 rounded text-[12px] cursor-pointer transition-all select-none bg-indigo-600/40 text-white font-semibold border-l-4 border-indigo-500`;
          } else {
            row.className = `explorer-item grid grid-cols-12 px-3 py-2 rounded text-[12px] cursor-pointer transition-all select-none hover:bg-slate-800 text-slate-200`;
          }
        }
      };

      const navigateTo = (path: string) => {
        if (!path || path.trim() === '') return;
        
        let target = path.trim();
        // Remove trailing backslashes unless it's a disk root like C:\
        if (target.length > 3 && target.endsWith('\\')) {
          target = target.substring(0, target.length - 1);
        }
        
        // Canonical format
        if (target.length === 2 && target.endsWith(':')) {
          // Keep S:, C:
        }
        
        currentPath = target;
        sidebarActiveId = currentPath.substring(0, 2).toUpperCase();
        selectedItemName = "";
        render();
      };

      const submitSelection = () => {
        if (isDirectoryOnly) {
          // Folder selection mode
          AppDialog._cleanup();
          resolve({
            canceled: false,
            filePath: currentPath,
            filePaths: [currentPath]
          });
        } else {
          // File Mode (Save or Open)
          if (!selectedItemName || selectedItemName.trim() === '') {
            AppDialog.alert(lang === 'KO' ? "선택된 파일명이 없습니다." : "No file is selected.");
            return;
          }
          const fullPath = currentPath.endsWith('\\') ? `${currentPath}${selectedItemName}` : `${currentPath}\\${selectedItemName}`;
          AppDialog._cleanup();
          resolve({
            canceled: false,
            filePath: fullPath,
            filePaths: [fullPath]
          });
        }
      };

      document.body.appendChild(root);
      render();
    });
  }
};

export const WinpeDialog = AppDialog;

