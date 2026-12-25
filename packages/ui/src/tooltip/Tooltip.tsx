import type { ReactNode } from 'react';
import { Tooltip as AriaTooltip, TooltipTrigger } from 'react-aria-components';
import styles from './Tooltip.module.css';

export interface TooltipProps {
  /** Short plain text; it becomes the trigger's description. */
  content: string;
  /** A kit `Button`, `IconButton` or `Link`. */
  children: ReactNode;
}

export function Tooltip({ content, children }: TooltipProps) {
  return (
    <TooltipTrigger delay={500}>
      {children}
      <AriaTooltip offset={6} className={styles['tooltip']!}>
        {content}
      </AriaTooltip>
    </TooltipTrigger>
  );
}
