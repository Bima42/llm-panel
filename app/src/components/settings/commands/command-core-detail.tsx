interface CommandCoreDetailProps {
    SettingsComponent?: React.FC;
}

export function CommandCoreDetail({ SettingsComponent }: CommandCoreDetailProps) {
    if (!SettingsComponent) {
        return (
            <p className="text-sm text-muted-foreground italic">
                No configuration available for this command.
            </p>
        );
    }

    return <SettingsComponent />;
}