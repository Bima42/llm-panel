import { ConfirmationDialog } from '@/components/dialog/dialog-confirmation';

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
    return (
        <ConfirmationDialog
            isOpen={isOpen}
            onClose={onClose}
            onConfirm={onConfirm}
            title="Delete Prompt"
            description={
                <>
                    Are you sure you want to delete the prompt{' '}
                    <strong className="font-medium text-neutral-900 dark:text-neutral-100">
                        "{promptName || 'this prompt'}"
                    </strong>
                    ? <br></br> This action cannot be undone.
                </>
            }
            confirmButtonText="Delete"
        />
    );
}