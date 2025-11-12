export interface SlashCommandOutputSection {
    range: {
        start: number;
        end: number;
    };
    icon: string;
    label: string;
    metadata: Record<string, unknown> | null;
}
