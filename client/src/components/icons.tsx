import { Bug, CalendarCheck, Code, Crown, Database, Droplet, ShieldCheck, Trophy, Webhook, Zap, Award, ShoppingCart, Server, Newspaper, KeyRound, FolderLock, Landmark, FlaskConical, ScanSearch } from 'lucide-react';

const ACH: Record<string, typeof Bug> = { Bug, CalendarCheck, Code, Crown, Database, Droplet, ShieldCheck, Trophy, Webhook, Zap, ScanSearch };
export const AchIcon = ({ name, className }: { name: string; className?: string }) => {
  const I = ACH[name] ?? Award;
  return <I className={className} />;
};

const LAB: Record<string, typeof Bug> = { vulnshop: ShoppingCart, vulnapi: Server, vulnblog: Newspaper, vulnauth: KeyRound, vulnfiles: FolderLock, vulnbank: Landmark, stegolab: ScanSearch };
export const LabIcon = ({ slug, className }: { slug: string; className?: string }) => {
  const I = LAB[slug] ?? FlaskConical;
  return <I className={className} />;
};
