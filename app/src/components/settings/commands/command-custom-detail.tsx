import { CommandManifest, CommandInput } from '@/types/TCommand';

interface CommandCustomDetailProps {
    manifest: CommandManifest;
}

function InputRow({ input }: { input: CommandInput }) {
    const meta: string[] = [`Type: ${input.type}`];
    if (input.required) meta.push('Required');
    if (input.default !== undefined) meta.push(`Default: "${input.default}"`);
    if (input.options) meta.push(`Options: ${input.options.join(', ')}`);

    return (
        <div className="px-3 py-2.5">
            <p className="text-sm font-medium text-foreground">{input.label}</p>
            <p className="text-xs text-muted-foreground mt-0.5">{meta.join(' · ')}</p>
        </div>
    );
}

export function CommandCustomDetail({ manifest }: CommandCustomDetailProps) {
    return (
        <div className="space-y-6">
            <section>
                <h3 className="text-sm font-semibold text-foreground mb-2">Executable</h3>
                <div className="rounded-md border border-border bg-muted/40 px-3 py-2 font-mono text-sm text-foreground">
                    {manifest.executable}
                </div>
            </section>

            {manifest.inputs.length > 0 && (
                <section>
                    <h3 className="text-sm font-semibold text-foreground mb-2">Inputs</h3>
                    <div className="rounded-md border border-border bg-muted/40 divide-y divide-border">
                        {manifest.inputs.map((input) => (
                            <InputRow key={input.key} input={input} />
                        ))}
                    </div>
                </section>
            )}
        </div>
    );
}