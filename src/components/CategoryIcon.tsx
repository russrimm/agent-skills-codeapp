import {
  Bot,
  Braces,
  Briefcase,
  ChartLine,
  Clapperboard,
  Cloud,
  Database,
  FileText,
  FlaskConical,
  GitBranch,
  Globe,
  Layers,
  Microscope,
  MousePointerClick,
  Palette,
  PenLine,
  ShieldCheck,
  Smartphone,
  type LucideIcon,
} from 'lucide-react'

const ICONS: Record<string, LucideIcon> = {
  'file-text': FileText,
  palette: Palette,
  globe: Globe,
  smartphone: Smartphone,
  'git-branch': GitBranch,
  'flask-conical': FlaskConical,
  'mouse-pointer-click': MousePointerClick,
  bot: Bot,
  cloud: Cloud,
  braces: Braces,
  database: Database,
  'shield-check': ShieldCheck,
  clapperboard: Clapperboard,
  'pen-line': PenLine,
  briefcase: Briefcase,
  'line-chart': ChartLine,
  microscope: Microscope,
  layers: Layers,
}

interface CategoryIconProps {
  name: string
  className?: string
}

export function CategoryIcon({ name, className }: CategoryIconProps) {
  const Icon = ICONS[name] ?? Layers
  return <Icon aria-hidden="true" className={className} />
}
