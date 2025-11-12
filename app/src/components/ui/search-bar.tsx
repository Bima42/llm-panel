import { Search } from 'lucide-react';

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
        size={15}
        className="absolute left-3 top-1/2 -translate-y-1/2 text-neutral-400"
      />
      <input
        type="text"
        placeholder={placeholder}
        value={searchTerm}
        onChange={(e) => setSearchTerm(e.target.value)}
        className="w-full pl-9 pr-3 py-1.5 text-sm bg-neutral-100 border border-neutral-200 rounded-md focus:outline-none focus:ring-1 focus:ring-neutral-400 transition-colors"
      />
    </div>
  );
};