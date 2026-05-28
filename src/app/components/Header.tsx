import { Button } from "./ui/button";
import { Moon, Sun, Bell } from "lucide-react";
import { useTheme } from "next-themes";
import { Badge } from "./ui/badge";

interface HeaderProps {
  onAlertsClick?: () => void;
  alertCount?: number;
}

export function Header({ onAlertsClick, alertCount = 0 }: HeaderProps) {
  const { theme, setTheme } = useTheme();

  return (
    <header className="sticky top-0 z-40 w-full border-b border-border bg-card/95 backdrop-blur-sm shadow-sm">
      <div className="flex h-16 items-center justify-between px-4">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-full bg-gradient-to-br from-[#003B8E] to-[#5B4DFF] flex items-center justify-center shadow-lg shadow-[#5B4DFF]/20">
            <svg
              viewBox="0 0 24 24"
              fill="none"
              className="w-6 h-6"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <path d="M12 2v20M2 12h20" className="text-white" />
              <circle cx="12" cy="12" r="8" className="text-white" fill="none" />
            </svg>
          </div>
          <div>
            <h1 className="font-medium leading-tight text-base">Meu SUS Digital</h1>
            <p className="text-xs text-muted-foreground">Triagem Inteligente</p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          {onAlertsClick && (
            <Button variant="ghost" size="icon" className="relative" onClick={onAlertsClick}>
              <Bell className="w-5 h-5" />
              {alertCount > 0 && (
                <Badge
                  variant="destructive"
                  className="absolute -top-1 -right-1 w-5 h-5 rounded-full p-0 flex items-center justify-center text-xs"
                >
                  {alertCount}
                </Badge>
              )}
            </Button>
          )}
          <Button
            variant="ghost"
            size="icon"
            onClick={() => setTheme(theme === "dark" ? "light" : "dark")}
            className="transition-transform hover:scale-110"
          >
            {theme === "dark" ? <Sun className="w-5 h-5" /> : <Moon className="w-5 h-5" />}
          </Button>
        </div>
      </div>
    </header>
  );
}
