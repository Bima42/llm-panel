import { useState, useEffect, useCallback } from 'react';
import { Check, Loader2, AlertTriangle } from 'lucide-react';
import { useDatabase } from '@/hooks/use-database';
import { useAgentStore } from '@/providers/store-provider';
import { Settings } from '@/types/TSettings';
import { Input } from '@/components/ui/input';
import { TooltipWrapper } from '@/components/ui/tooltip';
import { cn } from '@/lib/utils';

export function OpenRouterApiKeyManager() {
  const { getSettings, updateSettings } = useDatabase();
  const { validateApiKey } = useAgentStore((state) => state);

  // State
  const [settings, setSettings] = useState<Settings | null>(null);
  const [apiKey, setApiKey] = useState('');
  const [inputValue, setInputValue] = useState('');
  const [isFocused, setIsFocused] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [validationError, setValidationError] = useState<string | null>(null);

  const maskApiKey = useCallback((key: string) => {
    if (!key) return '';
    return `sk-or-${'•'.repeat(30)}${key.slice(-4)}`;
  }, []);

  useEffect(() => {
    const fetchSettings = async () => {
      const currentSettings = await getSettings();
      setSettings(currentSettings);
      const currentApiKey = currentSettings.openRouterApiKey || '';
      setApiKey(currentApiKey);
      setInputValue(currentApiKey ? maskApiKey(currentApiKey) : '');
    };
    fetchSettings();
  }, [getSettings, maskApiKey]);

  const handleSave = async () => {
    if (!inputValue || inputValue === apiKey || inputValue === maskApiKey(apiKey)) {
      if (!inputValue && apiKey) {
        setInputValue(maskApiKey(apiKey));
      }
      setValidationError(null);
      return;
    }

    setIsLoading(true);
    setValidationError(null);

    const result = await validateApiKey(inputValue);

    if (result.success && settings) {
      const newSettings = { ...settings, openRouterApiKey: inputValue };
      await updateSettings(newSettings);
      setApiKey(inputValue);
      setInputValue(maskApiKey(inputValue));
    } else {
      setValidationError(result.error || 'An unknown validation error occurred.');
    }
    
    setIsLoading(false);
  };

  const handleFocus = () => {
    setIsFocused(true);
    setInputValue(apiKey ? '' : '');
    setValidationError(null);
  };

  const handleBlur = () => {
    setIsFocused(false);
    handleSave();
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter') {
      e.currentTarget.blur();
    }
    if (e.key === 'Escape') {
      setInputValue(apiKey ? maskApiKey(apiKey) : '');
      setValidationError(null);
      e.currentTarget.blur();
    }
  };

  const hasValidKey = !!apiKey && !isFocused && !isLoading && !validationError;

  return (
    <section>
      <h2 className="text-base font-semibold text-foreground mb-1">OpenRouter API Key</h2>
      <p className="text-sm text-muted-foreground mb-3">
        Your API key is stored locally and securely. Click the field to edit.
      </p>
      <div className="flex flex-col gap-2">
        <TooltipWrapper text={apiKey ? "Click to edit" : "Enter your API Key"}>
          <div className="relative flex items-center">
            <Input
              type={isFocused || !apiKey ? 'text' : 'password'}
              value={inputValue}
              onFocus={handleFocus}
              onBlur={handleBlur}
              onChange={(e) => setInputValue(e.target.value)}
              onKeyDown={handleKeyDown}
              placeholder="sk-xxxxxxxxxx..."
              className={cn(
                'pr-10 bg-muted/40',
                { 'border-destructive focus-visible:ring-destructive/50': !!validationError },
                { 'border-green-500/50 dark:border-green-500/30': hasValidKey },
                { 'hover:bg-muted/60 cursor-pointer': !isFocused && !isLoading }
              )}
              disabled={isLoading}
            />
            <div className="absolute right-3 flex items-center justify-center pointer-events-none">
              {isLoading && <Loader2 className="h-4 w-4 animate-spin text-muted-foreground" />}
              {hasValidKey && <Check className="h-5 w-5 text-green-500" />}
            </div>
          </div>
        </TooltipWrapper>

        {validationError && (
          <div className="flex items-center gap-2 text-sm text-destructive px-2 pt-1">
            <AlertTriangle className="h-4 w-4" />
            <span>{validationError}</span>
          </div>
        )}
      </div>
    </section>
  );
}