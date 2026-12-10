import { useState } from 'react';
import { Wrench, Terminal, Copy, Check, ShieldAlert, Globe, Key, FileSearch } from 'lucide-react';
import { Badge, Card, cn } from './ui';
import { useToast } from './Toaster';

export interface RecommendedTool {
  id: string;
  name: string;
  category: 'Browser' | 'CLI' | 'Proxy' | 'Crypto' | 'Inspection';
  description: string;
  safeExample: string;
  safetyWarning: string;
}

const CATEGORY_ICONS: Record<string, any> = {
  Browser: Globe,
  CLI: Terminal,
  Proxy: Wrench,
  Crypto: Key,
  Inspection: FileSearch,
};

export function ContextualTools({ tools }: { tools: RecommendedTool[] }) {
  const { toast } = useToast();
  const [copiedId, setCopiedId] = useState<string | null>(null);

  if (!tools || !tools.length) return null;

  const copy = (id: string, text: string) => {
    navigator.clipboard.writeText(text);
    setCopiedId(id);
    toast("Buyruq nusxalandi");
    setTimeout(() => setCopiedId(null), 2000);
  };

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <h4 className="font-semibold text-white">Tavsiya etilgan vositalar</h4>
          <p className="text-xs text-slate-400">
            Aynan shu lab zaifliklarini kashf qilish uchun mos asboblar va xavfsiz o'quv misollari.
          </p>
        </div>
      </div>

      <div className="space-y-3">
        {tools.map((tool) => {
          const Icon = CATEGORY_ICONS[tool.category] || Wrench;
          return (
            <div
              key={tool.id}
              className="space-y-2.5 rounded-xl bg-ink-950 p-4 ring-1 ring-white/10"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <div className="grid size-7 place-items-center rounded-lg bg-brand-500/20 text-brand-300 ring-1 ring-brand-500/30">
                    <Icon className="size-3.5" />
                  </div>
                  <h5 className="font-semibold text-white text-sm">{tool.name}</h5>
                </div>
                <Badge tone="slate" className="text-[10px]">
                  {tool.category}
                </Badge>
              </div>

              <p className="text-xs leading-relaxed text-slate-300">
                {tool.description}
              </p>

              {/* Safe Educational Example */}
              <div className="space-y-1">
                <p className="text-[11px] font-semibold text-slate-400 uppercase tracking-wider">
                  Xavfsiz o'quv misoli:
                </p>
                <div className="relative flex items-center justify-between rounded-lg bg-ink-900/90 px-3 py-2 font-mono text-xs text-mint-300 ring-1 ring-white/5">
                  <span className="break-all select-all">{tool.safeExample}</span>
                  <button
                    onClick={() => copy(tool.id, tool.safeExample)}
                    className="ml-2 inline-flex items-center gap-1 text-[11px] font-sans font-medium text-slate-400 hover:text-white cursor-pointer"
                  >
                    {copiedId === tool.id ? (
                      <Check className="size-3.5 text-mint-400" />
                    ) : (
                      <Copy className="size-3.5" />
                    )}
                  </button>
                </div>
              </div>

              {/* Safety Warning */}
              <div className="flex items-start gap-2 rounded-lg bg-rose-500/10 p-2 text-[11px] text-rose-200/90 ring-1 ring-rose-500/20">
                <ShieldAlert className="size-3.5 shrink-0 mt-0.5 text-rose-400" />
                <p>{tool.safetyWarning}</p>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
