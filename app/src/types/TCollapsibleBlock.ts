export interface CollapsibleBlockImageData {
  id: string;
  extension: string;
  width: number;
  height: number;
}

export interface CollapsibleBlockSection {
  range: {
    start: number;
    end: number;
  };
  icon: string;
  label: string;
  metadata: string;
  imageData?: CollapsibleBlockImageData | null;
}