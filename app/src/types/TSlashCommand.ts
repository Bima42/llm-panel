export interface SlashCommandOutputSection {
    range: {
        start: number;
        end: number;
    };
    icon: string;
    label: string;
    type: string;
    metadata: Record<string, unknown> | null;
}
