import { CheckCircle2, AlertCircle, X } from 'lucide-react';

export interface ToastMessage {
  id: string;
  tone: 'success' | 'error' | 'info';
  text: string;
}

interface ToastProps {
  toast: ToastMessage | null;
  onDismiss: () => void;
}

export function Toast({ toast, onDismiss }: ToastProps) {
  if (!toast) return null;

  const isError = toast.tone === 'error';

  return (
    <div
      role={isError ? 'alert' : 'status'}
      aria-live={isError ? 'assertive' : 'polite'}
      className="fixed right-4 bottom-4 z-50 flex max-w-md items-center gap-3 rounded-lg border border-[#3A4259] bg-[#1E222D] px-4 py-3 text-sm text-[#F3F4F6] shadow-xl"
    >
      {isError ? (
        <AlertCircle className="h-4 w-4 shrink-0 text-[#EF4444]" aria-hidden="true" />
      ) : (
        <CheckCircle2 className="h-4 w-4 shrink-0 text-[#10B981]" aria-hidden="true" />
      )}
      <span className="flex-1 leading-snug">{toast.text}</span>
      <button
        type="button"
        onClick={onDismiss}
        aria-label="Dismiss notification"
        className="rounded p-1 text-[#9CA3AF] transition-colors hover:bg-[#252A38] hover:text-[#F3F4F6] cursor-pointer"
      >
        <X className="h-3.5 w-3.5" aria-hidden="true" />
      </button>
    </div>
  );
}
