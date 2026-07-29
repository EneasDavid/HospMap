import { Button } from "./ui/button";
import { Moon, Sun, Bell, ShieldCheck } from "lucide-react";
import { useTheme } from "next-themes";
import { Badge } from "./ui/badge";

interface HeaderProps {
  onAlertsClick?: () => void;
  alertCount?: number;
}

export function Header({ onAlertsClick, alertCount = 0 }: HeaderProps) {
  const { theme, setTheme } = useTheme();

  return (
    <header className="sticky top-0 z-40 w-full border-b border-slate-200/80 bg-white/95 backdrop-blur-xl dark:border-teal-300/10 dark:bg-[#071813]/95">
      <div className="flex h-16 items-center justify-between px-4 md:px-6">
        <div className="flex items-center gap-3">
          <div className="flex size-10 items-center justify-center rounded-xl bg-teal-700 shadow-lg shadow-teal-900/15">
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
            <h1 className="text-base font-semibold leading-tight tracking-tight">HospMap</h1>
            <p className="text-xs text-slate-500 dark:text-slate-400">Rede SUS verificada</p>
          </div>
          <a
            href="https://estabelecimentos.saude.gov.br/pages/estabelecimentos/consulta.jsp"
            target="_blank"
            rel="noreferrer"
            title="Abrir consulta oficial de estabelecimentos do CNES"
            className="ml-2 hidden items-center gap-1.5 rounded-full border border-teal-200 bg-teal-50 px-2.5 py-1 text-xs font-medium text-teal-800 transition hover:border-teal-400 hover:bg-teal-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-600 dark:border-teal-900 dark:bg-teal-950/40 dark:text-teal-200 dark:hover:bg-teal-900/50 sm:inline-flex"
          >
            <ShieldCheck className="size-3.5" />
            Dados oficiais CNES
          </a>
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
            className="rounded-xl transition-colors"
          >
            {theme === "dark" ? <Sun className="w-5 h-5" /> : <Moon className="w-5 h-5" />}
          </Button>
        </div>
      </div>
    </header>
  );
}
