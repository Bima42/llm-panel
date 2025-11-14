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
            <DialogContent className="border border-border bg-card text-foreground">
                <DialogHeader>
                    <DialogTitle className="font-semibold text-foreground">{title}</DialogTitle>
                    <DialogDescription className="text-muted-foreground">
                        <div className="pt-2">{description}</div>
                    </DialogDescription>
                </DialogHeader>
                <DialogFooter>
                    <SimpleButton
                        text={cancelButtonText}
                        onClick={onClose}
                        className="px-4 py-2 text-sm bg-secondary text-secondary-foreground hover:bg-secondary-hover"
                        rounded="md"
                    />
                    <SimpleButton
                        text={confirmButtonText}
                        onClick={onConfirm}
                        className="px-4 py-2 text-sm bg-destructive text-destructive-foreground hover:bg-destructive-hover"
                        rounded="md"
                    />
                </DialogFooter>
            </DialogContent>
        </Dialog>
    );
}