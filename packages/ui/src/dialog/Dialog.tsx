import type { ReactNode } from 'react';
import {
  Dialog as AriaDialog,
  DialogTrigger,
  Heading,
  Modal,
  ModalOverlay,
} from 'react-aria-components';
import styles from './Dialog.module.css';

export interface DialogProps {
  /** The element that opens the dialog, usually a `Button`. Focus returns to it on close. */
  trigger: ReactNode;
  title: string;
  /** Content, or a function that gets `close` to wire the dialog's own buttons. */
  children: ReactNode | ((close: () => void) => ReactNode);
  isOpen?: boolean;
  defaultOpen?: boolean;
  onOpenChange?: (isOpen: boolean) => void;
}

export function Dialog({ trigger, title, children, ...props }: DialogProps) {
  return (
    <DialogTrigger {...props}>
      {trigger}
      <ModalOverlay isDismissable className={styles['overlay']}>
        <Modal className={styles['modal']}>
          <AriaDialog className={styles['dialog']}>
            {({ close }) => (
              <>
                <Heading slot="title" className={styles['title']}>
                  {title}
                </Heading>
                {typeof children === 'function' ? children(close) : children}
              </>
            )}
          </AriaDialog>
        </Modal>
      </ModalOverlay>
    </DialogTrigger>
  );
}
