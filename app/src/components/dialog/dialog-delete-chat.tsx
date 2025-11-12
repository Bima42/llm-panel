import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogFooter,
    DialogHeader,
    DialogTitle,
  } from '@/components/ui/dialog';
  import { SimpleButton } from '@/components/ui/simple-button';
  
  interface DeleteChatDialogProps {
    isOpen: boolean;
    onClose: () => void;
    onConfirm: () => void;
    chatName?: string;
  }
  
  export function DeleteChatDialog({ isOpen, onClose, onConfirm, chatName }: DeleteChatDialogProps) {
    return (
      <Dialog open={isOpen} onOpenChange={(open) => !open && onClose()}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Delete Chat?</DialogTitle>
            <DialogDescription>
                <br></br>
              Are you sure you want to delete the chat named "{chatName}"? <br></br>This action cannot be undone.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <SimpleButton
              text="Cancel"
              onClick={onClose}
              className="px-4 py-2 text-sm bg-neutral-300 text-neutral-800 hover:bg-neutral-200"
              rounded="md"
              hoverClassName='hover:bg-neutral-400'
            />
            <SimpleButton
              text="Delete"
              onClick={onConfirm}
              className="px-4 py-2 text-sm bg-red-400 text-white hover:bg-red-600"
              rounded="md"
              hoverClassName='hover:bg-red-500'
            />
          </DialogFooter>
        </DialogContent>
      </Dialog>
    );
  }