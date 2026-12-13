import React, { useState, useEffect } from 'react';
import { motion, AnimatePresence, useDragControls, useMotionValue, animate } from 'motion/react';
import { useAppStore } from '@/store/useAppStore';
import { THEMES } from '@/constants';
import { Minus } from 'lucide-react';

export type ModalTypeStyle = 'center' | 'sidebar' | 'full';

interface ModalWrapperProps {
  isOpen: boolean;
  onClose: () => void;
  onMinimize?: () => void;
  isMinimized?: boolean;
  children: React.ReactNode;
  type?: ModalTypeStyle;
  className?: string; // Additional classes for the modal container
  maxWidth?: string; // e.g., 'max-w-2xl' for center type
  preventCloseOnOutsideClick?: boolean;
}

const ModalWrapper: React.FC<ModalWrapperProps> = ({ 
  isOpen, 
  onClose, 
  onMinimize,
  isMinimized = false,
  children, 
  type = 'center',
  className = "",
  maxWidth = "max-w-2xl",
  preventCloseOnOutsideClick = false
}) => {
  const { lang, themeId } = useAppStore();
  const isLight = Boolean(THEMES[themeId]?.isLight);

  const dragControls = useDragControls();
  const x = useMotionValue(0);
  const y = useMotionValue(0);

  const [constraints, setConstraints] = useState({ left: -200, right: 200, top: -150, bottom: 150 });

  useEffect(() => {
    if (type !== 'center') return;
    
    const updateConstraints = () => {
      // Let users drag the modal up to 45% of current screen width and 40% of screen height
      const w = window.innerWidth * 0.45;
      const h = window.innerHeight * 0.4;
      setConstraints({
        left: -w,
        right: w,
        top: -h,
        bottom: h
      });
    };
    
    updateConstraints();
    window.addEventListener('resize', updateConstraints);
    return () => window.removeEventListener('resize', updateConstraints);
  }, [type]);

  // Reset position coordinates when opening
  useEffect(() => {
    if (isOpen) {
      x.set(0);
      y.set(0);
    }
  }, [isOpen, x, y]);

  // Double-click handler to smoothly re-center the modal
  const handleDoubleClick = () => {
    animate(x, 0, { type: 'spring', stiffness: 300, damping: 30 });
    animate(y, 0, { type: 'spring', stiffness: 300, damping: 30 });
  };

  // Animation Variants
  const variants = {
    center: {
      initial: { opacity: 0, scale: 0.95, y: 10 },
      animate: { opacity: 1, scale: 1, y: 0 },
      exit: { opacity: 0, scale: 0.95, y: 10 }
    },
    sidebar: {
      initial: { opacity: 0, x: 50 },
      animate: { opacity: 1, x: 0 },
      exit: { opacity: 0, x: 50 }
    },
    full: {
      initial: { opacity: 0, scale: 1.05 },
      animate: { opacity: 1, scale: 1 },
      exit: { opacity: 0, scale: 1.05 }
    }
  };

  return (
    <AnimatePresence>
      {isOpen && (
        <div className={`fixed inset-0 z-[9990] overflow-hidden flex transition-all ${isMinimized ? 'pointer-events-none' : ''}`}>
          {/* Enhanced Technical Backdrop */}
          {!isMinimized && (
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={preventCloseOnOutsideClick ? undefined : onClose}
              className={`absolute inset-0 bg-slate-950/90 transition-all backdrop-blur-xl ${preventCloseOnOutsideClick ? 'cursor-default' : 'cursor-crosshair group'}`}
            >
              {/* Subtle Grid Pattern in Backdrop */}
              <div className="absolute inset-0 opacity-[0.05] pointer-events-none bg-[radial-gradient(#fff_1px,transparent_1px)] [background-size:30px_30px]" />
              {!preventCloseOnOutsideClick && (
                <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 text-[10px] font-black text-slate-500 uppercase tracking-[0.5em] opacity-0 group-hover:opacity-10 transition-opacity">
                  Click to close
                </div>
              )}
            </motion.div>
          )}
          
          {/* Positioning Container */}
          <div className={`relative z-10 w-full h-full flex ${
            type === 'center' ? 'items-center justify-center p-4' : 
            type === 'sidebar' ? 'justify-end' : 
            'items-center justify-center'
          } ${isMinimized ? 'hidden pointer-events-none w-0 h-0 overflow-hidden opacity-0' : 'pointer-events-none'}`}>
            <motion.div
              variants={variants[type]}
              initial="initial"
              animate="animate"
              exit="exit"
              transition={{ 
                duration: 0.4, 
                ease: [0.16, 1, 0.3, 1], // expo-out style
                opacity: { duration: 0.2 }
              }}
              drag={type === 'center'}
              dragControls={dragControls}
              dragListener={false}
              dragMomentum={false}
              dragElastic={0.05}
              dragConstraints={constraints}
              className={`
                pointer-events-auto flex flex-col relative
                ${type === 'center' ? `${maxWidth} w-full rounded-[32px] border shadow-[0_30px_60px_-15px_rgba(0,0,0,0.5)] overflow-hidden ${isLight ? 'border-slate-300 bg-white' : 'border-white/10 bg-slate-900'}` : ''}
                ${type === 'sidebar' ? 'w-80 h-full border-l border-white/10 bg-slate-950 shadow-[-10px_0_40px_rgba(0,0,0,0.4)]' : ''}
                ${type === 'full' ? 'w-full h-full bg-slate-950' : ''}
                ${className}
              `}
              style={{ 
                maxHeight: type === 'center' ? 'calc(92vh / var(--ui-scale, 1))' : '100%',
                x,
                y
              }}
            >
              {/* Draggable Header Handle for Center Modals */}
              {type === 'center' && (
                <div 
                  onPointerDown={(e) => {
                    if (e.button === 0) {
                      dragControls.start(e);
                    }
                  }}
                  onDoubleClick={handleDoubleClick}
                  className={`w-full h-8 shrink-0 border-b flex items-center justify-between px-6 cursor-grab active:cursor-grabbing select-none group ${isLight ? 'bg-slate-100/90 border-slate-200' : 'bg-slate-950/40 border-white/5'}`}
                  title={lang === 'KO' ? '드래그하여 창 이동 / 더블클릭 시 중앙 복원' : 'Drag to move window / Double-click to re-center'}
                >
                  <div className="flex items-center gap-1.5 pointer-events-none">
                    <div className="w-1.5 h-1.5 rounded-full bg-slate-500/50 group-hover:bg-blue-500/70 transition-colors" />
                    <span className="text-[9px] font-mono font-bold tracking-widest text-slate-500 group-hover:text-slate-400 transition-colors uppercase">
                      {lang === 'KO' ? '이동 가능' : 'DRAGGABLE WINDOW'}
                    </span>
                  </div>
                  
                  {/* Grip Dots */}
                  <div className="flex items-center gap-1 pointer-events-none">
                    <div className="w-1 h-1 rounded-full bg-white/20 group-hover:bg-white/40 transition-colors" />
                    <div className="w-1 h-1 rounded-full bg-white/20 group-hover:bg-white/40 transition-colors" />
                    <div className="w-1 h-1 rounded-full bg-white/20 group-hover:bg-white/40 transition-colors" />
                    <div className="w-1 h-1 rounded-full bg-white/20 group-hover:bg-white/40 transition-colors" />
                    <div className="w-1 h-1 rounded-full bg-white/20 group-hover:bg-white/40 transition-colors" />
                  </div>

                  {/* Reset Instruction */}
                  <div className="text-[8px] font-mono font-bold text-slate-600 uppercase pointer-events-none group-hover:text-blue-500/50 transition-colors">
                    {lang === 'KO' ? '더블클릭 시 원위치' : 'DBL-CLICK TO CENTER'}
                  </div>
                </div>
              )}

              {/* Sleek Top Bar Minimize Control */}
              {onMinimize && !isMinimized && (
                <div className="absolute top-10 right-6 z-50 flex items-center gap-1.5 animate-in fade-in duration-300">
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onMinimize();
                    }}
                    className="p-1.5 rounded-lg bg-white/5 hover:bg-white/15 border border-white/10 hover:border-white/20 text-slate-400 hover:text-white transition-all cursor-pointer flex items-center justify-center shadow-md active:scale-95"
                    title="최소화 (Minimize)"
                  >
                    <Minus className="w-3.5 h-3.5" />
                  </button>
                </div>
              )}
              
              <div className="flex-1 min-h-0 flex flex-col overflow-hidden w-full h-full">
                {children}
              </div>
            </motion.div>
          </div>
        </div>
      )}
    </AnimatePresence>
  );
};

export default ModalWrapper;
