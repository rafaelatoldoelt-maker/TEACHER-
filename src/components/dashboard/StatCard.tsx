import { Card, CardContent, CardHeader, CardTitle, CardFooter } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";
import { ReactNode } from "react";

export type StatCardProps = {
  title: string;
  value: ReactNode;
  description?: ReactNode;
  badge?: { label: string; variant?: "success" | "warning" | "info" | "secondary" };
  icon?: ReactNode;
  footer?: ReactNode;
  className?: string;
};

export function StatCard({ title, value, description, badge, icon, footer, className }: StatCardProps) {
  return (
    <Card className={cn("h-full transition-transform duration-300 hover:-translate-y-0.5", className)}>
      <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
        <CardTitle className="text-sm font-medium text-muted-foreground flex items-center gap-2">
          {icon}
          {title}
        </CardTitle>
        {badge && (
          <Badge variant="secondary" className={cn(
            badge.variant === "success" && "bg-success text-success-foreground",
            badge.variant === "warning" && "bg-warning text-warning-foreground",
            badge.variant === "info" && "bg-info text-info-foreground"
          )}>
            {badge.label}
          </Badge>
        )}
      </CardHeader>
      <CardContent>
        <div className="text-2xl font-bold leading-none tracking-tight">{value}</div>
        {description && (
          <p className="mt-1 text-sm text-muted-foreground">{description}</p>
        )}
      </CardContent>
      {footer && <CardFooter className="pt-0">{footer}</CardFooter>}
    </Card>
  );
}
