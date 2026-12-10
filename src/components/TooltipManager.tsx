
import React, { useState, useEffect } from 'react';
import TooltipOverlay from '@/components/TooltipOverlay';

interface TooltipManagerProps {
  isEnabled: boolean;
}

const TooltipManager: React.FC<TooltipManagerProps> = ({ isEnabled }) => {
  const [tooltipData, setTooltipData] = useState<{ title: string; description: string; x: number; y: number } | null>(null);

  useEffect(() => {
    if (!isEnabled) {
      setTooltipData(null);
      return;
    }

    let animationFrameId: number;

    const handleMouseMove = (e: MouseEvent) => {
      // Throttle slightly using rAF to prevent excessive updates
      cancelAnimationFrame(animationFrameId);
      animationFrameId = requestAnimationFrame(() => {
        const target = (e.target as HTMLElement).closest('[data-tooltip-title]');
        if (target) {
          const title = target.getAttribute('data-tooltip-title') || '';
          const desc = target.getAttribute('data-tooltip-desc') || '';
          if (title || desc) {
            setTooltipData({ title, description: desc, x: e.clientX, y: e.clientY });
          } else {
            setTooltipData(null);
          }
        } else {
          setTooltipData(null);
        }
      });
    };

    window.addEventListener('mousemove', handleMouseMove);
    return () => {
      window.removeEventListener('mousemove', handleMouseMove);
      cancelAnimationFrame(animationFrameId);
    };
  }, [isEnabled]);

  if (!isEnabled || !tooltipData) return null;

  return (
    <TooltipOverlay 
      title={tooltipData.title} 
      description={tooltipData.description} 
      x={tooltipData.x} 
      y={tooltipData.y} 
    />
  );
};

export default TooltipManager;
