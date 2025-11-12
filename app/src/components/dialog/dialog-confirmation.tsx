import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogFooter,
    DialogHeader,
    DialogTitle,
} from '@/components/ui/dialog';
import { SimpleButton } from '@/components/ui/simple-button';
import React from 'react';

interface ConfirmationDialogProps {
    isOpen: boolean;
    onClose: () => void;
    onConfirm: () => void;
    title: string;
    description: React.ReactNode;
    confirmButtonText?: string;
    cancelButtonText?: string;
}

export function ConfirmationDialog({
    isOpen,
    onClose,
    onConfirm,
    title,
    description,
    confirmButtonText = 'Confirm',
    cancelButtonText = 'Cancel',
}: ConfirmationDialogProps) {
    return (
        <Dialog open={isOpen} onOpenChange={(open) => !open && onClose()}>
            <DialogContent className="text-neutral-800">
                <DialogHeader>
                    <DialogTitle className="text-neutral-900">{title}</DialogTitle>
                    <DialogDescription className="text-neutral-500">
                        <div className="pt-2">{description}</div>
                    </DialogDescription>
                </DialogHeader>
                <DialogFooter>
                    <SimpleButton
                        text={cancelButtonText}
                        onClick={onClose}
                        className="px-4 py-2 text-sm bg-neutral-200 text-neutral-800 hover:bg-neutral-300 dark:bg-neutral-800 dark:text-neutral-200 dark:hover:bg-neutral-700"
                        rounded="md"
                    />
                    <SimpleButton
                        text={confirmButtonText}
                        onClick={onConfirm}
                        className="px-4 py-2 text-sm bg-red-300 text-white hover:bg-red-400 dark:bg-red-600 dark:hover:bg-red-700"
                        rounded="md"
                    />
                </DialogFooter>
            </DialogContent>
        </Dialog>
    );
}