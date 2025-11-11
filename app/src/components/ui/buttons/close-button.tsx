import { useTranslations } from 'next-intl';
import { X } from 'lucide-react';
import { SimpleButton } from '@/components/ui/simple-button';

export const CloseButton = ({ onClick }: { onClick: () => void }) => {
    const t = useTranslations();

    return (
        <SimpleButton
            icon={X}
            onClick={onClick}
            label={t('Common.close')}
            className="absolute top-3 right-3"
            size="md"
        />
    );
};
