import {
  Button,
  Text,
  UNSTABLE_Toast as AriaToast,
  UNSTABLE_ToastContent as ToastContent,
  UNSTABLE_ToastQueue as AriaToastQueue,
  UNSTABLE_ToastRegion as AriaToastRegion,
} from 'react-aria-components';
import styles from './Toast.module.css';

export interface ToastContentProps {
  title: string;
  description?: string;
  /** `danger` toasts stay until closed; the others close after six seconds. */
  tone?: 'neutral' | 'success' | 'danger';
}

const queue = new AriaToastQueue<ToastContentProps>();

/** Shows a toast in the mounted `ToastRegion`. */
export const toastQueue = {
  add(content: ToastContentProps) {
    return queue.add(content, content.tone === 'danger' ? undefined : { timeout: 6000 });
  },
  close(key: string) {
    queue.close(key);
  },
};

export interface ToastRegionProps {
  /** Accessible name of the region, already translated. Defaults to "Notifications". */
  'aria-label'?: string;
  /** Accessible name of each close button, already translated. */
  closeLabel?: string;
}

/** Mount once near the app root; it renders the toasts added through `toastQueue`. */
export function ToastRegion({ closeLabel = 'Close', ...props }: ToastRegionProps) {
  return (
    <AriaToastRegion queue={queue} {...props} className={styles['region']}>
      {({ toast }) => (
        // React Aria has no Escape handling for toasts; keydown bubbles up to this wrapper.
        <div
          style={{ display: 'contents' }}
          onKeyDown={(e) => {
            if (e.key === 'Escape') queue.close(toast.key);
          }}
        >
          <AriaToast
            toast={toast}
            className={`${styles['toast']} ${styles[toast.content.tone ?? 'neutral']}`}
          >
            <span className={styles['dot']} aria-hidden="true" />
            <ToastContent className={styles['content']}>
              <Text slot="title" className={styles['title']}>
                {toast.content.title}
              </Text>
              {toast.content.description && (
                <Text slot="description" className={styles['description']}>
                  {toast.content.description}
                </Text>
              )}
            </ToastContent>
            <Button slot="close" aria-label={closeLabel} className={styles['close']}>
              <span aria-hidden="true">×</span>
            </Button>
          </AriaToast>
        </div>
      )}
    </AriaToastRegion>
  );
}
