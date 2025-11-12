interface DeletePromptDialogProps {
    isOpen: boolean;
    onClose: () => void;
    onConfirm: () => void;
    promptName?: string;
  }
  
  export function DeletePromptDialog({
    isOpen,
    onClose,
    onConfirm,
    promptName,
  }: DeletePromptDialogProps) {
    if (!isOpen) return null;
  
    return (
      <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm">
        <div className="w-full max-w-sm rounded-lg bg-white p-6 shadow-xl">
          <h2 className="text-lg font-semibold text-neutral-800">Delete Prompt</h2>
          <p className="mt-2 text-sm text-neutral-600">
            Are you sure you want to delete the prompt{' '}
            <strong className="font-medium text-neutral-900">"{promptName || 'this prompt'}"</strong>? This
            action cannot be undone.
          </p>
          <div className="mt-6 flex justify-end gap-3">
            <button
              onClick={onClose}
              className="px-4 py-2 text-sm font-medium text-neutral-700 bg-neutral-100 rounded-md hover:bg-neutral-200 focus:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-neutral-500 transition-colors"
            >
              Cancel
            </button>
            <button
              onClick={onConfirm}
              className="px-4 py-2 text-sm font-medium text-white bg-red-600 rounded-md hover:bg-red-700 focus:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-red-500 transition-colors"
            >
              Delete
            </button>
          </div>
        </div>
      </div>
    );
  }