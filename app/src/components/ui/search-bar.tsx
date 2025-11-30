import { Search } from 'lucide-react';
import { Input } from './input';

interface SearchBarProps {
  searchTerm: string;
  setSearchTerm: (value: string) => void;
  placeholder?: string;
  className?: string;
}

export const SearchBar = ({ 
  searchTerm, 
  setSearchTerm, 
  placeholder = "Search...", 
  className = "" 
}: SearchBarProps) => {
  return (
    <div className={`relative ${className}`}>
      <Search
        size={14}
        className="absolute left-2.5 top-1/2 -translate-y-1/2 text-muted-foreground pointer-events-none"
      />
      <Input
        type="text"
        placeholder={placeholder}
        value={searchTerm}
        onChange={(e) => setSearchTerm(e.target.value)}
        className="h-7 pl-8 pr-3 text-xs placeholder:text-xs border-border shadow-none hover:border-border focus-visible:border-border focus-visible:ring-0"
      />
    </div>
  );
};