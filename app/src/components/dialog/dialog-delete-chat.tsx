import { ConfirmationDialog } from '@/components/dialog/dialog-confirmation';

interface DeleteChatDialogProps {
    isOpen: boolean;
    onClose: () => void;
    onConfirm: () => void;
    chatName?: string;
}

export function DeleteChatDialog({ isOpen, onClose, onConfirm, chatName }: DeleteChatDialogProps) {
    return (
        <ConfirmationDialog
            isOpen={isOpen}
            onClose={onClose}
            onConfirm={onConfirm}
            title="Delete Chat?"
            description={
                <>
                    Are you sure you want to delete the chat named "{chatName}"? <br />
                    This action cannot be undone.
                </>
            }
            confirmButtonText="Delete"
        />
    );
}