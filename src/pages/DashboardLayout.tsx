import { MainHeader } from "@/components/layout/MainHeader";
import Index from "./Index";

export default function DashboardLayout() {
  return (
    <div className="min-h-screen bg-background">
      <MainHeader />
      <Index />
    </div>
  );
}
