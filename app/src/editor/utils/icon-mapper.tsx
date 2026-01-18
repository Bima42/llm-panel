import * as React from 'react';
import * as LucideIcons from 'lucide-react';

/**
 * Maps a Lucide icon name to a React component.
 * 
 * The icon name MUST be provided in exact PascalCase as defined in lucide-react.
 * No normalization or transformation is performed.
 * 
 * Examples:
 * - "Globe" → <Globe size={14} />
 * - "GitGraph" → <GitGraph size={14} />
 * - "FileText" → <FileText size={14} />
 * - "invalid" → <File size={14} /> (fallback)
 * 
 * See https://lucide.dev for the full list of available icons.
 * 
 * @param iconName - Exact name of the Lucide icon component (e.g., "Globe", "Terminal")
 * @param size - Icon size in pixels (default: 14)
 * @returns React element representing the icon
 */
export function getIconComponent(iconName: string, size: number = 14): React.ReactNode {
    // Handle empty string
    if (!iconName) {
        return React.createElement(LucideIcons.File, { size });
    }
    
    // Direct lookup in lucide-react
    const IconComponent = (LucideIcons as any)[iconName];
    
    // Check if it's a valid React component
    // Lucide icons are ForwardRef objects (typeof === 'object'), not functions
    // We accept both functions and valid objects (not null/undefined)
    if (IconComponent && (typeof IconComponent === 'function' || typeof IconComponent === 'object')) {
        return React.createElement(IconComponent, { size });
    }
    
    // Fallback: use File icon
    console.warn(`[icon-mapper] Icon "${iconName}" not found in lucide-react, using File fallback`);
    return React.createElement(LucideIcons.File, { size });
}