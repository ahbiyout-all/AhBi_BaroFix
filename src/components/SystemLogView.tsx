import React, { useState, useEffect, useRef } from 'react';
import { logService } from '@/services/logService';
import { SYSTEM_ICONS } from '@/constants';

export const SystemLogView: React.FC = () => {
    const [logs, setLogs] = useState(logService.getLogs());
    const [filter, setFilter] = useState<string>('all');
    const [visibleLimit, setVisibleLimit] = useState<number>(50);
    const scrollRef = useRef<HTMLDivElement>(null);

    useEffect(() => {
        const unsubscribe = logService.subscribe((newLogs) => {
            setLogs(newLogs);
        });
        return () => { unsubscribe(); };
    }, []);

    const filteredLogs = logs.filter(log => {
        if (filter === 'all') return true;
        if (filter === 'error') return log.level === 'error';
        if (filter === 'cmd') return log.level === 'cmd';
        return true;
    });

    const displayedLogs = filteredLogs.slice(0, visibleLimit);

    return (
        <div className="flex flex-col h-full bg-slate-950/20 rounded-3xl border border-white/5 overflow-hidden backdrop-blur-xl">
            <div className="flex items-center justify-between p-4 border-b border-white/5 bg-white/5">
                <div className="flex items-center gap-2">
                    <SYSTEM_ICONS.Shield className="w-4 h-4 text-indigo-400" />
                    <span className="text-xs font-black uppercase tracking-widest text-indigo-300">System Logs</span>
                </div>
                <div className="flex items-center gap-2">
                    <button 
                        onClick={() => { setFilter('all'); setVisibleLimit(50); }}
                        className={`px-3 py-1 rounded-full text-[10px] font-black uppercase transition-all cursor-pointer ${filter === 'all' ? 'bg-indigo-500 text-white' : 'bg-white/5 text-white/40 hover:bg-white/10'}`}
                    >
                        All
                    </button>
                    <button 
                        onClick={() => { setFilter('cmd'); setVisibleLimit(50); }}
                        className={`px-3 py-1 rounded-full text-[10px] font-black uppercase transition-all cursor-pointer ${filter === 'cmd' ? 'bg-amber-500 text-white' : 'bg-white/5 text-white/40 hover:bg-white/10'}`}
                    >
                        Commands
                    </button>
                    <button 
                        onClick={() => { setFilter('error'); setVisibleLimit(50); }}
                        className={`px-3 py-1 rounded-full text-[10px] font-black uppercase transition-all cursor-pointer ${filter === 'error' ? 'bg-rose-500 text-white' : 'bg-white/5 text-white/40 hover:bg-white/10'}`}
                    >
                        Errors
                    </button>
                    <div className="w-px h-4 bg-white/10 mx-1" />
                    <button 
                        onClick={() => logService.clearLogs()}
                        className="p-1.5 hover:bg-rose-500/20 rounded-lg text-white/40 hover:text-rose-400 transition-colors cursor-pointer"
                        title="Clear logs"
                    >
                        <SYSTEM_ICONS.Trash className="w-4 h-4" />
                    </button>
                </div>
            </div>

            <div className="flex-1 overflow-y-auto p-2 space-y-1 font-mono text-[11px]" ref={scrollRef}>
                {displayedLogs.map((log, i) => (
                    <div 
                        key={log.timestamp + '-' + i}
                        className={`p-2 rounded-xl flex flex-col gap-1 border border-transparent hover:border-white/5 transition-all duration-150 animate-fade-in ${
                            log.level === 'error' ? 'bg-rose-500/5 text-rose-300' : 
                            log.level === 'warn' ? 'bg-amber-500/5 text-amber-300' :
                            log.level === 'cmd' ? 'bg-indigo-500/5 text-indigo-200' : 'text-white/60'
                        }`}
                    >
                        <div className="flex items-center gap-2 opacity-80">
                            <span className="text-[9px] font-bold opacity-40 shrink-0">
                                {new Date(log.timestamp).toLocaleTimeString()}
                            </span>
                            <span className={`px-1.5 py-0.5 rounded text-[8px] font-black uppercase ${
                                log.level === 'error' ? 'bg-rose-500/20 text-rose-400' : 
                                log.level === 'warn' ? 'bg-amber-500/20 text-amber-400' :
                                log.level === 'cmd' ? 'bg-indigo-500/20 text-indigo-400' : 'bg-white/10'
                            }`}>
                                {log.level}
                            </span>
                            <span className="font-bold truncate">{log.message}</span>
                        </div>
                        {log.details && (
                            <div className="pl-4 border-l border-white/10 ml-2 mt-1 py-1 text-[10px] opacity-70 whitespace-pre-wrap break-all bg-black/20 rounded p-2">
                                {log.details}
                            </div>
                        )}
                    </div>
                ))}

                {filteredLogs.length > visibleLimit && (
                    <button
                        onClick={() => setVisibleLimit(prev => prev + 50)}
                        className="w-full py-2.5 mt-2 rounded-xl text-[10px] font-bold uppercase tracking-wider text-slate-400 bg-white/5 hover:bg-white/10 hover:text-white transition-colors cursor-pointer"
                    >
                        Show More Logs ({filteredLogs.length - visibleLimit} left)
                    </button>
                )}

                {filteredLogs.length === 0 && (
                    <div className="h-full flex items-center justify-center text-white/20 uppercase text-[10px] font-black tracking-widest py-20">
                        No logs recorded
                    </div>
                )}
            </div>
        </div>
    );
};
