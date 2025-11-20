import { useState, useEffect, useCallback } from 'react';
import { Check, Loader2, AlertTriangle } from 'lucide-react';
import { useSettingsStore } from '@/providers/store-provider';
import { Input } from '@/components/ui/input';
import { TooltipWrapper } from '@/components/ui/tooltip';
import { cn } from '@/lib/utils';

export function OpenRouterApiKeyManager() {
  const { 
    settings, 
    updateSettings, 
    validateApiKey, 
    loadSettings 
  } = useSettingsStore((state) => state);

  const [inputValue, setInputValue] = useState('');
  const [isFocused, setIsFocused] = useState(false);
  const [isValidating, setIsValidating] = useState(false);
  const [localError, setLocalError] = useState<string | null>(null);

  const apiKey = settings?.openRouterApiKey || '';

  const maskApiKey = useCallback((key: string) => {
    if (!key) return '';
    return `sk-or-${'•'.repeat(30)}${key.slice(-4)}`;
  }, []);

  useEffect(() => {
    if (!settings) {
      loadSettings();
    }
  }, [settings, loadSettings]);

  useEffect(() => {
    if (settings && !isFocused) {
      setInputValue(apiKey ? maskApiKey(apiKey) : '');
    }
  }, [settings, apiKey, isFocused, maskApiKey]);

  const handleSave = async () => {
    if (!inputValue || inputValue === apiKey || inputValue === maskApiKey(apiKey)) {
      if (!inputValue && apiKey) {
        setInputValue(maskApiKey(apiKey));
      }
      setLocalError(null);
      return;
    }

    setIsValidating(true);
    setLocalError(null);

    // Direct usage of the returned object
    const result = await validateApiKey(inputValue);

    if (result.success) {
      await updateSettings({ openRouterApiKey: inputValue });
    } else {
      setLocalError(result.error || 'Invalid API Key');
    }
    
    setIsValidating(false);
  };

  const handleFocus = () => {
    setIsFocused(true);
    setInputValue('');
    setLocalError(null);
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
      setLocalError(null);
      e.currentTarget.blur();
    }
  };

  const hasValidKey = !!apiKey && !isFocused && !isValidating && !localError;

  if (!settings) return <div className="h-10 w-full animate-pulse bg-muted rounded" />;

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
                { 'border-destructive focus-visible:ring-destructive/50': !!localError },
                { 'border-green-500/50 dark:border-green-500/30': hasValidKey },
                { 'hover:bg-muted/60 cursor-pointer': !isFocused && !isValidating }
              )}
              disabled={isValidating}
            />
            <div className="absolute right-3 flex items-center justify-center pointer-events-none">
              {isValidating && <Loader2 className="h-4 w-4 animate-spin text-muted-foreground" />}
              {hasValidKey && <Check className="h-5 w-5 text-green-500" />}
            </div>
          </div>
        </TooltipWrapper>

        {localError && (
          <div className="flex items-center gap-2 text-sm text-destructive px-2 pt-1">
            <AlertTriangle className="h-4 w-4" />
            <span>{localError}</span>
          </div>
        )}
      </div>
    </section>
  );
}