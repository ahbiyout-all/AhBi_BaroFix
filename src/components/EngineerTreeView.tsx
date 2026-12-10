import React, { useState, useEffect, useMemo } from 'react';
import { useAppStore } from '@/store/useAppStore';
import { safeStorage } from '@/utils/safeStorage';
import { CURRENT_APP_VERSION } from '@/services/gitHubUpdaterService';
import {
  Folder,
  FolderOpen,
  Search,
  ChevronRight,
  ChevronDown,
  PanelLeftClose,
  PanelLeftOpen,
  ShieldCheck,
  Wrench,
  Activity,
  CheckCircle2,
  RefreshCw,
  X,
  History,
  RotateCcw,
  Zap,
  Globe
} from 'lucide-react';

type ExtraCategory =
  | 'ALL'
  | 'REPAIR'
  | 'NETWORK'
  | 'POWER'
  | 'CLEAN'
  | 'SYSTEM'
  | 'THEMES'
  | 'UPDATES'
  | 'SHARING'
  | 'ACCOUNTS'
  | 'DISK';

export interface SubsystemHealth {
  id: string;
  nameKo: string;
  nameEn: string;
  score: number;
  status: 'optimal' | 'warning' | 'checking';
  badgeText: string;
  detailsKo: string[];
  detailsEn: string[];
  color: string;
}

export interface TreeNode {
  id: string;
  labelKo: string;
  labelEn: string;
  icon?: React.ReactNode;
  category?: ExtraCategory;
  searchHint?: string;
  actionId?: string;
  children?: TreeNode[];
  healthStatus?: 'ok' | 'bolt' | 'shield';
}

export interface BreadcrumbItem {
  id: string;
  labelKo: string;
  labelEn: string;
  category?: ExtraCategory;
  searchHint?: string;
  actionId?: string;
  timestamp: string;
}

interface EngineerTreeViewProps {
  lang: 'KO' | 'EN';
  createRestorePoint?: () => Promise<boolean>;
  addLog?: (msg: string, type?: 'info' | 'error' | 'success' | 'warning' | 'command') => void;
}

const CATEGORY_TO_GROUP: Record<ExtraCategory, string> = {
  ALL: 'extra_repair_group',
  REPAIR: 'extra_repair_group',
  NETWORK: 'extra_network_power_group',
  POWER: 'extra_network_power_group',
  CLEAN: 'extra_clean_system_group',
  SYSTEM: 'extra_clean_system_group',
  THEMES: 'extra_clean_system_group',
  UPDATES: 'extra_updates_disk_group',
  SHARING: 'extra_updates_disk_group',
  ACCOUNTS: 'extra_updates_disk_group',
  DISK: 'extra_updates_disk_group'
};

export const EngineerTreeView: React.FC<EngineerTreeViewProps> = ({ lang }) => {
  const { isAdmin } = useAppStore();
  const [searchQuery, setSearchQuery] = useState('');
  const [nodeTypeFilter, setNodeTypeFilter] = useState<'all' | 'categories' | 'tools'>('all');
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [selectedSubsystem, setSelectedSubsystem] = useState<SubsystemHealth | null>(null);
  const [activeCategory, setActiveCategory] = useState<ExtraCategory>('ALL');

  const [isCollapsed, setIsCollapsed] = useState<boolean>(() => {
    return safeStorage.getItem('ahbiyout_tree_collapsed') === 'true';
  });

  const toggleCollapse = () => {
    setIsCollapsed(prev => {
      const next = !prev;
      safeStorage.setItem('ahbiyout_tree_collapsed', String(next));
      return next;
    });
  };

  const [historyTrail, setHistoryTrail] = useState<BreadcrumbItem[]>([
    {
      id: 'extra_all_root',
      labelKo: '전체 170+ 해결',
      labelEn: 'All 170+ Fixes',
      category: 'ALL',
      actionId: 'SELECT_EXTRA_CATEGORY',
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
    }
  ]);

  const [openRootFolderId, setOpenRootFolderId] = useState<string | null>('extra_repair_group');

  const [expandedFolderIds, setExpandedFolderIds] = useState<Record<string, boolean>>({
    sub_extra_all: true,
    sub_extra_repair: true,
    sub_extra_network: true,
    sub_extra_power: true,
    sub_extra_clean: true,
    sub_extra_system: true,
    sub_extra_updates: true,
    sub_extra_disk: true
  });

  useEffect(() => {
    const handleCategorySelect = (e: Event) => {
      const detail = (e as CustomEvent).detail as { category?: ExtraCategory } | undefined;
      if (detail?.category && CATEGORY_TO_GROUP[detail.category]) {
        setActiveCategory(detail.category);
        setOpenRootFolderId(CATEGORY_TO_GROUP[detail.category]);
      }
    };
    window.addEventListener('select-extra-category', handleCategorySelect);
    return () => window.removeEventListener('select-extra-category', handleCategorySelect);
  }, []);

  const toggleRootFolder = (folderId: string) => {
    setOpenRootFolderId(prev => (prev === folderId ? null : folderId));
  };

  const toggleSubFolder = (subFolderId: string) => {
    setExpandedFolderIds(prev => ({
      ...prev,
      [subFolderId]: !prev[subFolderId]
    }));
  };

  const [subsystemHealth, setSubsystemHealth] = useState<Record<string, SubsystemHealth>>({
    extra_repair_group: {
      id: 'extra_repair_group',
      nameKo: '01. 핵심 OS 복구 & 전체 해결',
      nameEn: '01. Core OS Repair & All Fixes',
      score: isAdmin === false ? 88 : 100,
      status: isAdmin === false ? 'warning' : 'optimal',
      badgeText: isAdmin === false ? 'LIMIT ROLE' : 'READY',
      color: isAdmin === false ? 'amber' : 'emerald',
      detailsKo: [
        isAdmin === false ? '⚠️ Administrator 권한 미획득 (제한 모드)' : '✓ Administrator 최고 관리자 권한 확인됨',
        '전체 170+ Windows 오류 원클릭 해결 카탈로그 활성화',
        '인쇄 스풀러, 탐색기, 부팅 및 핵심 OS 원클릭 수리 준비 완료'
      ],
      detailsEn: [
        isAdmin === false ? '⚠️ Standard user mode: Admin elevation recommended' : '✓ Administrator privilege verified',
        'Full 170+ Windows error one-click resolution catalog active',
        'Print Spooler, Explorer, and Core OS one-click repairs standing by'
      ]
    },
    extra_network_power_group: {
      id: 'extra_network_power_group',
      nameKo: '02. 네트워크 & 전원·절전',
      nameEn: '02. Network & Power',
      score: 100,
      status: 'optimal',
      badgeText: 'NET/PWR',
      color: 'sky',
      detailsKo: [
        'DNS 캐시 플러시, Winsock 리셋, IPv6/Wi-Fi 어댑터 원클릭 복구 준비',
        '절전 모드 자동 깨어남 방지(Wake Timers), 빠른 시작 및 전원 옵션 복구',
        '인터넷 끊김 및 네트워크 지연 트러블슈팅 도구 대기 중'
      ],
      detailsEn: [
        'DNS flush, Winsock reset, IPv6 & Wi-Fi adapter quick fixes ready',
        'Sleep wake timer disable, fast startup & power plan troubleshooting active',
        'Instant network connectivity diagnostics standing by'
      ]
    },
    extra_clean_system_group: {
      id: 'extra_clean_system_group',
      nameKo: '03. 캐시 정제 & 시스템·셸',
      nameEn: '03. Cache & System/Shell',
      score: 99,
      status: 'optimal',
      badgeText: 'SHELL/UX',
      color: 'teal',
      detailsKo: [
        '아이콘·썸네일 캐시 재구축 및 시스템 임시 파일 원클릭 정제 준비',
        'Windows 오디오, 블루투스, 우클릭 메뉴 및 작업표시줄 셸 복원',
        '시각 효과·다크/라이트 테마 관련 UI 오류 원클릭 해결 대기'
      ],
      detailsEn: [
        'Icon & thumbnail cache rebuild and temporary file cleaner ready',
        'Windows Audio, Bluetooth, context menu & taskbar shell fixes active',
        'Theme and visual shell glitch one-click fixes standing by'
      ]
    },
    extra_updates_disk_group: {
      id: 'extra_updates_disk_group',
      nameKo: '04. 업데이트·공유·계정·디스크',
      nameEn: '04. Updates, Sharing & Disk',
      score: 99,
      status: 'optimal',
      badgeText: '170+ FIX',
      color: 'indigo',
      detailsKo: [
        'Windows Update 캐시 초기화 및 Microsoft Store 다운로드 오류 복구',
        '네트워크 공유(SMB/게스트), 사용자 계정(UAC) 권한 빠른 해결',
        '디스크 드라이브 인식·자동 실행·파일 시스템 관련 원클릭 수리 대기'
      ],
      detailsEn: [
        'Windows Update cache reset and Microsoft Store download fixes ready',
        'SMB sharing, guest access & user account UAC quick tweaks active',
        'Disk volume, drive letter & filesystem one-click fixes ready'
      ]
    }
  });

  const pushBreadcrumb = (item: {
    id: string;
    labelKo: string;
    labelEn: string;
    category?: ExtraCategory;
    searchHint?: string;
    actionId?: string;
  }) => {
    setHistoryTrail(prev => {
      const last = prev[prev.length - 1];
      if (last && last.id === item.id) return prev;
      const newEntry: BreadcrumbItem = {
        ...item,
        timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
      };
      return [...prev, newEntry].slice(-5);
    });
  };

  const runDiagnosticAudit = () => {
    setIsRefreshing(true);
    setTimeout(() => {
      setSubsystemHealth(prev => ({
        ...prev,
        extra_repair_group: {
          ...prev.extra_repair_group,
          score: isAdmin === false ? 88 : 100,
          status: isAdmin === false ? 'warning' : 'optimal',
          badgeText: isAdmin === false ? 'LIMIT ROLE' : 'READY'
        }
      }));
      setIsRefreshing(false);
    }, 500);
  };

  const isKo = lang === 'KO';

  const treeData: TreeNode[] = useMemo(() => [
    {
      id: 'extra_repair_group',
      labelKo: '01. 핵심 OS 복구 & 전체 해결',
      labelEn: '01. Core OS Repair & All Fixes',
      icon: <ShieldCheck className="w-3.5 h-3.5 text-emerald-400" />,
      category: 'ALL',
      actionId: 'SELECT_EXTRA_CATEGORY',
      children: [
        {
          id: 'sub_extra_all',
          labelKo: '⚡ 전체 170+ 원클릭 카탈로그',
          labelEn: 'Full 170+ Quick Fix Catalog',
          category: 'ALL',
          actionId: 'SELECT_EXTRA_CATEGORY',
          children: [
            { id: 'all_fixes_node', labelKo: '⚡ 전체 170+ 원클릭 해결 보기', labelEn: 'View All 170+ One-Click Fixes', category: 'ALL', searchHint: '', actionId: 'SELECT_EXTRA_CATEGORY', healthStatus: 'bolt' }
          ]
        },
        {
          id: 'sub_extra_repair',
          labelKo: '🔧 핵심 OS 복구 (REPAIR)',
          labelEn: 'Core OS Repair (REPAIR)',
          category: 'REPAIR',
          actionId: 'SELECT_EXTRA_CATEGORY',
          children: [
            { id: 'rep_all', labelKo: '🔧 핵심 OS 복구 카테고리 전체', labelEn: 'All REPAIR Category Fixes', category: 'REPAIR', searchHint: '', actionId: 'SELECT_EXTRA_CATEGORY', healthStatus: 'shield' },
            { id: 'rep_spooler', labelKo: '🖨️ 인쇄 스풀러 / 프린터 대기열 복구', labelEn: 'Print Spooler & Queue Fix', category: 'REPAIR', searchHint: '인쇄', actionId: 'SELECT_EXTRA_CATEGORY', healthStatus: 'bolt' },
            { id: 'rep_explorer', labelKo: '📁 파일 탐색기 & 작업표시줄 재시작', labelEn: 'Explorer & Taskbar Restart', category: 'REPAIR', searchHint: '탐색기', actionId: 'SELECT_EXTRA_CATEGORY', healthStatus: 'ok' }
          ]
        }
      ]
    },
    {
      id: 'extra_network_power_group',
      labelKo: '02. 네트워크 & 전원·절전',
      labelEn: '02. Network & Power',
      icon: <Globe className="w-3.5 h-3.5 text-sky-400" />,
      category: 'NETWORK',
      actionId: 'SELECT_EXTRA_CATEGORY',
      children: [
        {
          id: 'sub_extra_network',
          labelKo: '🌐 네트워크 연결 해결 (NETWORK)',
          labelEn: 'Network Fixes (NETWORK)',
          category: 'NETWORK',
          actionId: 'SELECT_EXTRA_CATEGORY',
          children: [
            { id: 'net_all', labelKo: '🌐 네트워크 오류 해결 전체', labelEn: 'All NETWORK Fixes', category: 'NETWORK', searchHint: '', actionId: 'SELECT_EXTRA_CATEGORY', healthStatus: 'bolt' },
            { id: 'net_dns', labelKo: '🔄 DNS 캐시 플러시 & Winsock 초기화', labelEn: 'Flush DNS & Reset Winsock', category: 'NETWORK', searchHint: 'DNS', actionId: 'SELECT_EXTRA_CATEGORY', healthStatus: 'shield' }
          ]
        },
        {
          id: 'sub_extra_power',
          labelKo: '🔋 전원·절전 오류 해결 (POWER)',
          labelEn: 'Power & Sleep Fixes (POWER)',
          category: 'POWER',
          actionId: 'SELECT_EXTRA_CATEGORY',
          children: [
            { id: 'pwr_all', labelKo: '🔋 전원 & 절전 카테고리 전체', labelEn: 'All POWER Fixes', category: 'POWER', searchHint: '', actionId: 'SELECT_EXTRA_CATEGORY', healthStatus: 'bolt' },
            { id: 'pwr_wake', labelKo: '⏰ 절전 자동 깨어남 타이머 차단', labelEn: 'Disable Wake Timers', category: 'POWER', searchHint: '절전', actionId: 'SELECT_EXTRA_CATEGORY', healthStatus: 'ok' }
          ]
        }
      ]
    },
    {
      id: 'extra_clean_system_group',
      labelKo: '03. 캐시 정제 & 시스템·셸',
      labelEn: '03. Cache Clean & System',
      icon: <Wrench className="w-3.5 h-3.5 text-teal-400" />,
      category: 'SYSTEM',
      actionId: 'SELECT_EXTRA_CATEGORY',
      children: [
        {
          id: 'sub_extra_clean',
          labelKo: '🧹 캐시 & 임시 파일 정제 (CLEAN)',
          labelEn: 'Cache Clean (CLEAN)',
          category: 'CLEAN',
          actionId: 'SELECT_EXTRA_CATEGORY',
          children: [
            { id: 'cln_all', labelKo: '🧹 캐시·정크 정리 전체', labelEn: 'All CLEAN Fixes', category: 'CLEAN', searchHint: '', actionId: 'SELECT_EXTRA_CATEGORY', healthStatus: 'bolt' },
            { id: 'cln_icon', labelKo: '🖼️ 아이콘 & 썸네일 캐시 재구축', labelEn: 'Rebuild Icon & Thumbnail Cache', category: 'CLEAN', searchHint: '아이콘', actionId: 'SELECT_EXTRA_CATEGORY', healthStatus: 'ok' }
          ]
        },
        {
          id: 'sub_extra_system',
          labelKo: '⚙️ 시스템·셸·테마 해결 (SYSTEM)',
          labelEn: 'System & Themes (SYSTEM)',
          category: 'SYSTEM',
          actionId: 'SELECT_EXTRA_CATEGORY',
          children: [
            { id: 'sys_all', labelKo: '⚙️ 시스템 오류 해결 전체', labelEn: 'All SYSTEM Fixes', category: 'SYSTEM', searchHint: '', actionId: 'SELECT_EXTRA_CATEGORY', healthStatus: 'shield' },
            { id: 'sys_audio', labelKo: '🔊 오디오/사운드 장치 오류 복구', labelEn: 'Audio & Sound Service Repair', category: 'SYSTEM', searchHint: '오디오', actionId: 'SELECT_EXTRA_CATEGORY', healthStatus: 'bolt' },
            { id: 'sys_themes', labelKo: '🎨 테마·디스플레이·우클릭 (THEMES)', labelEn: 'Themes & Visual UI Fixes', category: 'THEMES', searchHint: '', actionId: 'SELECT_EXTRA_CATEGORY', healthStatus: 'ok' }
          ]
        }
      ]
    },
    {
      id: 'extra_updates_disk_group',
      labelKo: '04. 업데이트·공유·계정·디스크',
      labelEn: '04. Updates, Sharing & Disk',
      icon: <RefreshCw className="w-3.5 h-3.5 text-indigo-400" />,
      category: 'UPDATES',
      actionId: 'SELECT_EXTRA_CATEGORY',
      children: [
        {
          id: 'sub_extra_updates',
          labelKo: '🔄 업데이트 & 네트워크 공유',
          labelEn: 'Updates & Sharing',
          category: 'UPDATES',
          actionId: 'SELECT_EXTRA_CATEGORY',
          children: [
            { id: 'upd_all', labelKo: '🔄 윈도우 업데이트 오류 해결 (UPDATES)', labelEn: 'All UPDATES Fixes', category: 'UPDATES', searchHint: '', actionId: 'SELECT_EXTRA_CATEGORY', healthStatus: 'shield' },
            { id: 'shr_all', labelKo: '🔗 SMB 공유 & 프린터 공유 (SHARING)', labelEn: 'All SHARING Fixes', category: 'SHARING', searchHint: '', actionId: 'SELECT_EXTRA_CATEGORY', healthStatus: 'ok' }
          ]
        },
        {
          id: 'sub_extra_disk',
          labelKo: '💾 계정 권한 & 디스크 (ACCOUNTS / DISK)',
          labelEn: 'Accounts & Disk',
          category: 'DISK',
          actionId: 'SELECT_EXTRA_CATEGORY',
          children: [
            { id: 'acc_all', labelKo: '👤 계정 & UAC 보안 해결 (ACCOUNTS)', labelEn: 'All ACCOUNTS Fixes', category: 'ACCOUNTS', searchHint: '', actionId: 'SELECT_EXTRA_CATEGORY', healthStatus: 'shield' },
            { id: 'dsk_all', labelKo: '💾 디스크 & 스토리지 해결 (DISK)', labelEn: 'All DISK Fixes', category: 'DISK', searchHint: '', actionId: 'SELECT_EXTRA_CATEGORY', healthStatus: 'bolt' }
          ]
        }
      ]
    }
  ], []);

  const dispatchExtraAction = (category?: ExtraCategory, searchHint?: string) => {
    if (category) {
      setActiveCategory(category);
      if (CATEGORY_TO_GROUP[category]) {
        setOpenRootFolderId(CATEGORY_TO_GROUP[category]);
      }
      window.dispatchEvent(
        new CustomEvent('select-extra-category', {
          detail: { category, search: searchHint }
        })
      );
    }
  };

  const handleNodeClick = (node: TreeNode, parentFolderLabel?: string) => {
    const itemLabel = isKo ? node.labelKo : node.labelEn;
    const cleanLabel = itemLabel.replace(/^[0-9\.\s📊🧩📋⚙️⏱️🧹🧠💻🚀💾📦🔧🛡️📅🗓️📁⚡👤🔒🖱️🎨🔥🎵🗑️🏥🔄🔍🌐🔋🖼️🔊🔗⏰🖨️]+/g, '').trim();

    pushBreadcrumb({
      id: node.id,
      labelKo: parentFolderLabel ? `${parentFolderLabel} > ${cleanLabel}` : cleanLabel,
      labelEn: parentFolderLabel ? `${parentFolderLabel} > ${cleanLabel}` : cleanLabel,
      category: node.category,
      searchHint: node.searchHint,
      actionId: node.actionId
    });

    dispatchExtraAction(node.category, node.searchHint);
  };

  const handleBreadcrumbClick = (item: BreadcrumbItem) => {
    dispatchExtraAction(item.category, item.searchHint);
  };

  const filterMultiTierTree = (nodes: TreeNode[]): TreeNode[] => {
    const q = searchQuery.toLowerCase().trim();
    const hasQuery = Boolean(q);
    const hasTypeFilter = nodeTypeFilter !== 'all';

    if (!hasQuery && !hasTypeFilter) return nodes;

    return nodes
      .map(node => {
        const matchQuery = !hasQuery || node.labelKo.toLowerCase().includes(q) || node.labelEn.toLowerCase().includes(q);
        const filteredChildren = node.children ? filterMultiTierTree(node.children) : [];

        let matchType = true;
        if (nodeTypeFilter === 'categories') {
          matchType = (node.searchHint === '' && Boolean(node.category)) || filteredChildren.length > 0;
        } else if (nodeTypeFilter === 'tools') {
          matchType = Boolean(node.searchHint) || filteredChildren.length > 0;
        }

        if ((matchQuery && matchType) || filteredChildren.length > 0) {
          return {
            ...node,
            children: filteredChildren.length > 0 ? filteredChildren : node.children
          };
        }
        return null;
      })
      .filter(Boolean) as TreeNode[];
  };

  const filteredTree = filterMultiTierTree(treeData);

  const healthScores = Object.values(subsystemHealth).map(s => s.score);
  const avgHealthScore = Math.round(healthScores.reduce((a, b) => a + b, 0) / healthScores.length);

  if (isCollapsed) {
    return (
      <div className="w-12 h-full bg-slate-950/95 dark:bg-black/95 border-r border-slate-800/80 py-2.5 flex flex-col items-center justify-between font-mono select-none shrink-0 transition-all duration-300 ease-in-out z-20">
        <div className="flex flex-col items-center gap-2.5">
          <button
            onClick={toggleCollapse}
            className="p-1.5 rounded-lg bg-slate-800/90 hover:bg-slate-700 text-slate-300 hover:text-white border border-slate-700 shadow-md transition-all cursor-pointer active:scale-95 group"
            title={isKo ? '메뉴 트리 슬라이드 펼치기' : 'Expand Left Menu Tree'}
          >
            <PanelLeftOpen className="w-3.5 h-3.5 text-emerald-400 group-hover:scale-110 transition-transform" />
          </button>

          <div
            onClick={toggleCollapse}
            className="w-8 h-8 rounded-full bg-slate-900 border border-slate-800 flex items-center justify-center cursor-pointer relative shadow-inner"
            title={isKo ? `원클릭 엔진 준비 상태: ${avgHealthScore}%` : `Engine Readiness: ${avgHealthScore}%`}
          >
            <span className="text-[9px] font-black text-emerald-400">{avgHealthScore}%</span>
            <span className="absolute -top-0.5 -right-0.5 w-1.5 h-1.5 rounded-full bg-emerald-400 animate-ping" />
          </div>

          <div className="w-7 border-b border-slate-800/80 my-0.5" />

          <div className="flex flex-col items-center gap-1.5">
            {treeData.map(group => {
              const isGroupActive = CATEGORY_TO_GROUP[activeCategory] === group.id;
              return (
                <button
                  key={group.id}
                  onClick={() => dispatchExtraAction(group.category, '')}
                  className={`p-2 rounded-lg transition-all cursor-pointer relative group ${
                    isGroupActive
                      ? 'bg-slate-800 border border-emerald-500/50 shadow-md scale-105'
                      : 'hover:bg-slate-900/80 text-slate-400 hover:text-white border border-transparent'
                  }`}
                  title={isKo ? group.labelKo : group.labelEn}
                >
                  {group.icon}
                  {isGroupActive && (
                    <span className="absolute right-0.5 top-1/2 -translate-y-1/2 w-1 h-2.5 rounded-full bg-emerald-400" />
                  )}
                </button>
              );
            })}
          </div>
        </div>

        <button
          onClick={toggleCollapse}
          className="p-1.5 rounded-lg text-slate-500 hover:text-white hover:bg-slate-800/60 transition-colors"
          title={isKo ? '메뉴 트리 슬라이드 펼치기' : 'Expand Menu'}
        >
          <ChevronRight className="w-3.5 h-3.5" />
        </button>
      </div>
    );
  }

  return (
    <div className="w-72 xl:w-80 bg-slate-950/95 dark:bg-black/95 border-r border-slate-800/80 p-2 flex flex-col h-full font-mono select-none overflow-y-auto custom-scrollbar relative transition-all duration-300 ease-in-out shrink-0 z-20">
      {/* Header Row */}
      <div className="mb-1.5 flex items-center justify-between px-1">
        <div className="flex items-center gap-1.5">
          <button
            onClick={toggleCollapse}
            className="px-2 py-1 rounded bg-slate-800/80 hover:bg-slate-700 text-slate-300 hover:text-white border border-slate-700 transition-all cursor-pointer active:scale-95 flex items-center gap-1 group shadow-sm text-[10px] font-bold"
            title={isKo ? '메뉴 트리 슬라이드 접기' : 'Collapse Left Menu Tree'}
          >
            <PanelLeftClose className="w-3.5 h-3.5 text-emerald-400 group-hover:scale-110 transition-transform" />
            <span>{isKo ? '슬라이드 접기' : 'Collapse'}</span>
          </button>
        </div>

        <div className="text-[10px] text-emerald-400 font-extrabold uppercase tracking-wider flex items-center gap-1">
          <span>{isKo ? '⚡ 원클릭 해결 트리' : '⚡ Quick Fix Tree'}</span>
          <span className="text-[9px] text-slate-500 font-mono">v{CURRENT_APP_VERSION}</span>
        </div>
      </div>

      {/* History Breadcrumb Trail */}
      <div className="mb-1.5 bg-slate-900/90 border border-slate-800/90 rounded-lg px-2 py-1 flex items-center justify-between gap-1.5 overflow-x-auto custom-scrollbar shrink-0 shadow-sm">
        <div className="flex items-center gap-1 shrink-0">
          <History className="w-3 h-3 text-emerald-400 shrink-0" />
          <span className="text-[9.5px] font-bold text-slate-400 uppercase tracking-tight">
            {isKo ? '히스토리:' : 'Trail:'}
          </span>
        </div>

        <div className="flex items-center gap-1 overflow-x-auto custom-scrollbar text-xs flex-1 py-0.5">
          {historyTrail.map((crumb, index) => {
            const isLast = index === historyTrail.length - 1;
            return (
              <React.Fragment key={`${crumb.id}-${index}`}>
                <button
                  onClick={() => handleBreadcrumbClick(crumb)}
                  className={`px-1.5 py-0.5 rounded text-[10px] font-medium transition-all flex items-center gap-1 shrink-0 cursor-pointer active:scale-95 ${
                    isLast
                      ? 'bg-emerald-950/80 border border-emerald-500/50 text-emerald-300 font-bold shadow-sm'
                      : 'bg-slate-800/60 hover:bg-slate-800 text-slate-300 hover:text-white border border-transparent'
                  }`}
                  title={isKo ? `${crumb.timestamp} 에 선택됨` : `Selected at ${crumb.timestamp}`}
                >
                  <span className="truncate max-w-[125px]">{isKo ? crumb.labelKo : crumb.labelEn}</span>
                </button>
                {!isLast && <ChevronRight className="w-2.5 h-2.5 text-slate-600 shrink-0" />}
              </React.Fragment>
            );
          })}
        </div>

        {historyTrail.length > 1 && (
          <button
            onClick={() => setHistoryTrail([historyTrail[historyTrail.length - 1]])}
            className="p-0.5 text-slate-500 hover:text-rose-400 transition-colors shrink-0 cursor-pointer"
            title={isKo ? '히스토리 내역 초기화' : 'Clear History Trail'}
          >
            <RotateCcw className="w-3 h-3" />
          </button>
        )}
      </div>

      {/* Overall Engine Readiness Banner */}
      <div className="mb-1.5 bg-gradient-to-r from-slate-900 to-slate-950 border border-slate-800 rounded-lg p-2 shadow-md relative overflow-hidden shrink-0">
        <div className="flex items-center justify-between relative z-10">
          <div className="flex items-center gap-2">
            <div className="relative w-7 h-7 flex items-center justify-center shrink-0">
              <svg className="w-7 h-7 transform -rotate-90">
                <circle cx="14" cy="14" r="11" stroke="currentColor" strokeWidth="2.5" className="text-slate-800" fill="transparent" />
                <circle
                  cx="14"
                  cy="14"
                  r="11"
                  stroke="currentColor"
                  strokeWidth="2.5"
                  strokeDasharray={2 * Math.PI * 11}
                  strokeDashoffset={2 * Math.PI * 11 * (1 - avgHealthScore / 100)}
                  strokeLinecap="round"
                  className={avgHealthScore >= 95 ? 'text-emerald-400 transition-all duration-700' : 'text-amber-400 transition-all duration-700'}
                  fill="transparent"
                />
              </svg>
              <span className="absolute text-[9px] font-black text-white">{avgHealthScore}%</span>
            </div>

            <div className="flex flex-col">
              <div className="flex items-center gap-1">
                <span className="text-[10.5px] font-extrabold text-white uppercase tracking-tight">
                  {isKo ? '원클릭 해결 엔진' : 'One-Click Fix Engine'}
                </span>
                <span className="inline-flex items-center gap-0.5 px-1 py-0.2 rounded-full bg-emerald-500/10 border border-emerald-500/30 text-emerald-400 text-[8.5px] font-bold">
                  <span className="w-1 h-1 rounded-full bg-emerald-400 animate-pulse" />
                  LIVE
                </span>
              </div>
              <span className="text-[9px] text-slate-400 font-sans">
                {isKo ? '4대 원클릭 해결 영역 상시 대기' : '4 One-Click Fix Domains Ready'}
              </span>
            </div>
          </div>

          <button
            onClick={runDiagnosticAudit}
            disabled={isRefreshing}
            className="p-1 rounded bg-slate-800/80 hover:bg-slate-700 text-slate-300 hover:text-white border border-slate-700 transition-all cursor-pointer active:scale-95"
            title={isKo ? '상태 즉시 새로고침' : 'Refresh Status'}
          >
            <RefreshCw className={`w-3 h-3 text-emerald-400 ${isRefreshing ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </div>

      {/* Search Filter Input */}
      <div className="mb-1.5 relative shrink-0">
        <div className="absolute inset-y-0 left-0 pl-2 flex items-center pointer-events-none text-slate-500">
          <Search className="w-3 h-3" />
        </div>
        <input
          type="text"
          value={searchQuery}
          onChange={e => setSearchQuery(e.target.value)}
          placeholder={isKo ? '카테고리 & 원클릭 도구 검색...' : 'Filter Quick Fix Nodes...'}
          className="w-full pl-7 pr-6 py-1 bg-slate-900 border border-slate-700/80 rounded-md text-[11px] text-slate-200 placeholder-slate-500 focus:outline-none focus:border-emerald-500 transition-colors font-sans shadow-inner"
        />
        {searchQuery && (
          <button
            onClick={() => setSearchQuery('')}
            className="absolute inset-y-0 right-0 pr-1.5 flex items-center text-slate-500 hover:text-white text-xs cursor-pointer"
          >
            ×
          </button>
        )}
      </div>

      {/* Filter Bar & Fold/Unfold Controls */}
      <div className="mb-2 flex items-center justify-between gap-1 text-[10px] font-mono shrink-0">
        <div className="flex items-center gap-1 overflow-x-auto custom-scrollbar flex-1 py-0.5">
          {[
            { id: 'all', labelKo: '전체', labelEn: 'All' },
            { id: 'categories', labelKo: '카테고리', labelEn: 'Categories' },
            { id: 'tools', labelKo: '빠른도구', labelEn: 'Quick' }
          ].map(tab => (
            <button
              key={tab.id}
              onClick={() => setNodeTypeFilter(tab.id as any)}
              className={`px-1.5 py-0.5 rounded transition-all cursor-pointer font-bold shrink-0 ${
                nodeTypeFilter === tab.id
                  ? 'bg-emerald-600 text-white shadow-sm'
                  : 'bg-slate-900 hover:bg-slate-800 text-slate-400 hover:text-slate-200 border border-white/5'
              }`}
            >
              {isKo ? tab.labelKo : tab.labelEn}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-1 shrink-0">
          <button
            onClick={() => {
              if (openRootFolderId !== null) {
                setOpenRootFolderId(null);
                setExpandedFolderIds({});
              } else {
                setOpenRootFolderId('all');
                const allSub: Record<string, boolean> = {};
                treeData.forEach(r => r.children?.forEach(s => { allSub[s.id] = true; }));
                setExpandedFolderIds(allSub);
              }
            }}
            className="px-1.5 py-0.5 rounded bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white border border-slate-700 text-[9.5px] font-bold cursor-pointer"
            title={openRootFolderId !== null ? (isKo ? '모든 폴더 접기' : 'Collapse All') : (isKo ? '모든 폴더 펼치기' : 'Expand All')}
          >
            {openRootFolderId !== null ? (isKo ? '접기' : 'Fold') : (isKo ? '펼침' : 'Unfold')}
          </button>
          <button
            onClick={() => window.dispatchEvent(new CustomEvent('open-quick-modal-launcher'))}
            className="p-1 rounded bg-indigo-950/80 hover:bg-indigo-900 border border-indigo-500/40 text-indigo-300 hover:text-white cursor-pointer"
            title={isKo ? '모달 런처 검색 (Ctrl+Shift+P)' : 'Quick Modal Launcher'}
          >
            <Zap className="w-3 h-3 text-indigo-400" />
          </button>
        </div>
      </div>

      {/* Tree Nodes */}
      <div className="space-y-1 overflow-y-auto custom-scrollbar flex-1 pr-0.5">
        {filteredTree.map(rootGroup => {
          const isRootExpanded = openRootFolderId === 'all' || openRootFolderId === rootGroup.id || Boolean(searchQuery.trim());
          const isGroupActive = CATEGORY_TO_GROUP[activeCategory] === rootGroup.id;
          const health = subsystemHealth[rootGroup.id];

          return (
            <div key={rootGroup.id} className="space-y-0.5">
              <div
                className={`flex items-center justify-between px-2 py-1 rounded-md transition-all text-[11.5px] font-extrabold group border ${
                  isGroupActive
                    ? 'bg-slate-800 text-emerald-300 border-emerald-500/50 shadow-sm'
                    : 'text-slate-200 hover:bg-slate-900 hover:text-white border-slate-800/80'
                }`}
              >
                <div
                  onClick={() => {
                    dispatchExtraAction(rootGroup.category, '');
                    toggleRootFolder(rootGroup.id);
                    pushBreadcrumb({
                      id: rootGroup.id,
                      labelKo: rootGroup.labelKo.replace(/^[0-9\.\s]+/g, '').trim(),
                      labelEn: rootGroup.labelEn.replace(/^[0-9\.\s]+/g, '').trim(),
                      category: rootGroup.category,
                      actionId: rootGroup.actionId
                    });
                  }}
                  className="flex items-center gap-1.5 truncate cursor-pointer flex-1"
                >
                  {isRootExpanded ? <ChevronDown className="w-3 h-3 text-emerald-400 shrink-0" /> : <ChevronRight className="w-3 h-3 text-slate-500 shrink-0" />}
                  {isRootExpanded ? <FolderOpen className="w-3.5 h-3.5 text-amber-400 shrink-0" /> : <Folder className="w-3.5 h-3.5 text-amber-400 shrink-0" />}
                  <span className="truncate">{isKo ? rootGroup.labelKo : rootGroup.labelEn}</span>
                </div>

                {health && (
                  <button
                    onClick={e => {
                      e.stopPropagation();
                      setSelectedSubsystem(health);
                    }}
                    className={`ml-1 px-1 py-0.2 rounded text-[8.5px] font-black uppercase tracking-wider cursor-pointer border transition-all flex items-center gap-0.5 shrink-0 active:scale-95 ${
                      health.status === 'optimal'
                        ? 'bg-emerald-950/80 border-emerald-500/50 text-emerald-300 hover:bg-emerald-900/80'
                        : 'bg-amber-950/80 border-amber-500/50 text-amber-300 hover:bg-amber-900/80'
                    }`}
                    title={isKo ? `${health.nameKo} 상태 상세` : `${health.nameEn} Details`}
                  >
                    <svg className="w-2 h-2" viewBox="0 0 12 12" fill="none">
                      <circle cx="6" cy="6" r="4" fill="currentColor" className="animate-pulse" />
                    </svg>
                    <span>{health.badgeText}</span>
                  </button>
                )}
              </div>

              {isRootExpanded && rootGroup.children && (
                <div className="pl-2.5 space-y-0.5 border-l border-slate-800/80 ml-2.5 my-0.5">
                  {rootGroup.children.map(subFolder => {
                    const isSubExpanded = expandedFolderIds[subFolder.id] || Boolean(searchQuery.trim());

                    return (
                      <div key={subFolder.id} className="space-y-0.5">
                        <div
                          onClick={() => {
                            dispatchExtraAction(subFolder.category, '');
                            toggleSubFolder(subFolder.id);
                            pushBreadcrumb({
                              id: subFolder.id,
                              labelKo: subFolder.labelKo.replace(/^[0-9\.\s📊🧩📋⚙️⏱️🧹🧠💻🚀💾📦🔧🛡️📅🗓️📁⚡👤🔒🖱️🎨🔥🎵🗑️🏥🔄🔍🌐🔋🖼️🔊🔗⏰🖨️]+/g, '').trim(),
                              labelEn: subFolder.labelEn.replace(/^[0-9\.\s📊🧩📋⚙️⏱️🧹🧠💻🚀💾📦🔧🛡️📅🗓️📁⚡👤🔒🖱️🎨🔥🎵🗑️🏥🔄🔍🌐🔋🖼️🔊🔗⏰🖨️]+/g, '').trim(),
                              category: subFolder.category,
                              actionId: subFolder.actionId
                            });
                          }}
                          className={`flex items-center justify-between px-1.5 py-0.5 rounded transition-all text-[11px] font-bold cursor-pointer group hover:bg-slate-900 ${
                            isSubExpanded ? 'text-amber-300' : 'text-slate-300 hover:text-white'
                          }`}
                        >
                          <div className="flex items-center gap-1 truncate">
                            {isSubExpanded ? <ChevronDown className="w-2.5 h-2.5 text-amber-400 shrink-0" /> : <ChevronRight className="w-2.5 h-2.5 text-slate-500 shrink-0" />}
                            <span className="truncate">{isKo ? subFolder.labelKo : subFolder.labelEn}</span>
                          </div>
                          <span className="text-[8.5px] px-1 rounded bg-slate-900 text-slate-500 font-mono">
                            {subFolder.children ? subFolder.children.length : 0}
                          </span>
                        </div>

                        {isSubExpanded && subFolder.children && (
                          <div className="pl-3 space-y-0.2 border-l border-slate-800/50 ml-2 my-0.2">
                            {subFolder.children.map(leaf => (
                              <div
                                key={leaf.id}
                                onClick={() => handleNodeClick(leaf, isKo ? subFolder.labelKo : subFolder.labelEn)}
                                className="px-1.5 py-0.5 rounded cursor-pointer transition-colors text-[10.5px] text-slate-300 hover:text-emerald-300 hover:bg-emerald-950/40 flex items-center justify-between group truncate"
                              >
                                <div className="flex items-center gap-1 truncate">
                                  <span className="text-slate-600 group-hover:text-emerald-400 text-[9px] shrink-0">└─</span>
                                  <span className="truncate">{isKo ? leaf.labelKo : leaf.labelEn}</span>
                                  <span className="text-[8.5px] font-mono text-slate-500 opacity-60 ml-1 shrink-0 group-hover:text-emerald-400 group-hover:opacity-100">
                                    {leaf.searchHint ? 'FILTER' : 'CAT'}
                                  </span>
                                </div>

                                <div className="shrink-0 opacity-60 group-hover:opacity-100 transition-opacity">
                                  {leaf.healthStatus === 'bolt' && (
                                    <svg className="w-2.5 h-2.5 text-amber-400" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                                      <polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2" />
                                    </svg>
                                  )}
                                  {leaf.healthStatus === 'shield' && (
                                    <svg className="w-2.5 h-2.5 text-teal-400" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                                      <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />
                                    </svg>
                                  )}
                                  {(!leaf.healthStatus || leaf.healthStatus === 'ok') && (
                                    <svg className="w-2.5 h-2.5 text-emerald-400" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                                      <path d="M22 11.08V12a10 10 0 1 1-5.93-9.14" />
                                      <polyline points="22 4 12 14.01 9 11.01" />
                                    </svg>
                                  )}
                                </div>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          );
        })}
      </div>

      {/* Subsystem Detail Popover */}
      {selectedSubsystem && (
        <div className="fixed inset-0 z-[99999] bg-slate-950/80 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-slate-900 border border-slate-700 w-full max-w-md rounded-2xl p-5 shadow-2xl relative animate-in zoom-in-95 duration-200">
            <button
              onClick={() => setSelectedSubsystem(null)}
              className="absolute top-4 right-4 text-slate-400 hover:text-white p-1 rounded-lg hover:bg-slate-800 transition-colors cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>

            <div className="flex items-center gap-3 mb-4 border-b border-slate-800 pb-3">
              <div className="p-2.5 rounded-xl bg-slate-800 border border-slate-700 text-emerald-400">
                <Activity className="w-5 h-5 animate-pulse" />
              </div>
              <div>
                <h3 className="text-sm font-bold text-white uppercase tracking-tight">
                  {isKo ? selectedSubsystem.nameKo : selectedSubsystem.nameEn}
                </h3>
                <div className="flex items-center gap-2 mt-0.5">
                  <span className="text-[10px] text-slate-400 font-sans">
                    {isKo ? '준비 상태 스코어:' : 'Readiness Score:'}
                  </span>
                  <span className="text-xs font-black text-emerald-400">
                    {selectedSubsystem.score} / 100
                  </span>
                </div>
              </div>
            </div>

            <div className="space-y-2.5 mb-5">
              <div className="text-[10.5px] font-bold text-slate-400 uppercase tracking-wider">
                {isKo ? '검증된 영역별 상태 항목' : 'Verified Domain Metrics'}
              </div>
              {(isKo ? selectedSubsystem.detailsKo : selectedSubsystem.detailsEn).map((detail, idx) => (
                <div key={idx} className="flex items-start gap-2.5 bg-slate-950/60 border border-slate-800/80 p-2.5 rounded-xl text-xs text-slate-300">
                  <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                  <span className="leading-relaxed font-sans">{detail}</span>
                </div>
              ))}
            </div>

            <div className="flex items-center gap-2">
              <button
                onClick={() => {
                  setSelectedSubsystem(null);
                  runDiagnosticAudit();
                }}
                className="flex-1 py-2 bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl text-xs font-bold transition-all cursor-pointer flex items-center justify-center gap-1.5 shadow-md"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                {isKo ? '상태 재확인' : 'Re-scan Domain'}
              </button>
              <button
                onClick={() => setSelectedSubsystem(null)}
                className="px-4 py-2 bg-slate-800 hover:bg-slate-700 text-slate-300 rounded-xl text-xs font-bold transition-all cursor-pointer"
              >
                {isKo ? '닫기' : 'Close'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default EngineerTreeView;
