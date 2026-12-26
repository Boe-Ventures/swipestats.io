import {
  Calendar,
  ChartBar,
  ChartLine,
  Clock,
  Code,
  Cog,
  File,
  Heart,
  Layers,
  Lightbulb,
  Link as LinkIcon,
  ShieldCheck,
  Sparkles,
  Star,
  Target,
  Users,
  XCircle,
  Zap,
} from "lucide-react";
import Image from "next/image";

interface Feature {
  title: string;
  description: string;
  icon?: string;
  image?: string;
  imageAlt?: string;
}

interface FeatureGridProps {
  features: Feature[];
  variant?: "default" | "showcase";
}

const iconMap: Record<string, React.ComponentType<{ className?: string }>> = {
  calendar: Calendar,
  "shield-check": ShieldCheck,
  code: Code,
  document: File,
  "lightning-bolt": Zap,
  lightbulb: Lightbulb,
  layers: Layers,
  "chart-bar": ChartBar,
  star: Star,
  users: Users,
  cog: Cog,
  link: LinkIcon,
  "chart-line": ChartLine,
  heart: Heart,
  clock: Clock,
  sparkles: Sparkles,
  target: Target,
  "x-circle": XCircle,
};

export function FeatureGrid({
  features,
  variant = "default",
}: FeatureGridProps) {
  const cols = features.length % 3 === 0 ? "sm:grid-cols-3" : "sm:grid-cols-2";

  return (
    <div className={`grid gap-4 ${cols}`}>
      {features.map((feature, index) => {
        const IconComponent = feature.icon ? iconMap[feature.icon] : null;
        return (
          <div
            key={index}
            className="border-border flex flex-col overflow-hidden rounded-[18px] border"
          >
            {variant === "showcase" && feature.image && (
              <div className="bg-muted relative aspect-video w-full">
                <Image
                  src={feature.image}
                  alt={feature.imageAlt || feature.title}
                  fill
                  className="object-cover"
                />
              </div>
            )}
            <div className="flex flex-col gap-2.5 p-5">
              {IconComponent && (
                <span className="bg-muted text-primary grid size-8 place-items-center rounded-[10px]">
                  <IconComponent className="size-4" />
                </span>
              )}
              <p className="mt-1 text-[17px] font-[750] tracking-[-0.02em]">
                {feature.title}
              </p>
              <p className="text-muted-foreground text-[15px] leading-[1.55]">
                {feature.description}
              </p>
            </div>
          </div>
        );
      })}
    </div>
  );
}
