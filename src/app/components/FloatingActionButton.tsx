import { Camera, Languages, MessageCircle, MessageSquare, Mic, Plus, Zap } from "lucide-react";
import { Button } from "./ui/button";
import { useState } from "react";
import { Card } from "./ui/card";
import { motion, AnimatePresence } from "motion/react";

interface FloatingActionButtonProps {
  onStartTriage: (mode: "auto" | "text" | "audio" | "photo" | "quick" | "translate") => void;
  chatOpen?: boolean;
  onFocusChat?: () => void;
}

export function FloatingActionButton({ onStartTriage, chatOpen = false, onFocusChat }: FloatingActionButtonProps) {
  const [isOpen, setIsOpen] = useState(false);

  const options = [
    {
      icon: MessageSquare,
      label: "Conversar por Texto",
      mode: "text" as const,
      color: "bg-[#003B8E] hover:bg-[#003B8E]/90",
    },
    {
      icon: Mic,
      label: "Gravar Áudio",
      mode: "audio" as const,
      color: "bg-[#5B4DFF] hover:bg-[#5B4DFF]/90",
    },
    {
      icon: Camera,
      label: "Enviar Foto",
      mode: "photo" as const,
      color: "bg-[#2563eb] hover:bg-[#2563eb]/90",
    },
    {
      icon: Zap,
      label: "Perguntas Rápidas",
      mode: "quick" as const,
      color: "bg-[#1a4d7a] hover:bg-[#1a4d7a]/90",
    },
    {
      icon: Languages,
      label: "Tradução Multilíngue",
      mode: "translate" as const,
      color: "bg-[#0f766e] hover:bg-[#0f766e]/90",
    },
  ];

  return (
    <div className="fixed bottom-[calc(env(safe-area-inset-bottom)+1.25rem)] right-4 z-[9999] sm:bottom-6 sm:right-6">
      <AnimatePresence>
        {isOpen && (
          <motion.div
            initial={{ opacity: 0, scale: 0.8, y: 20 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.8, y: 20 }}
            transition={{ duration: 0.2 }}
            className="absolute bottom-20 right-0 space-y-2.5"
          >
            {options.map((option, index) => (
              <motion.div
                key={option.mode}
                initial={{ opacity: 0, x: 20 }}
                animate={{ opacity: 1, x: 0 }}
                transition={{ delay: index * 0.05 }}
              >
                <Card className="rounded-2xl border-2 bg-card/95 p-2.5 shadow-xl backdrop-blur-sm transition-transform hover:scale-[1.02]">
                  <button
                    onClick={() => {
                      onStartTriage(option.mode);
                      setIsOpen(false);
                    }}
                    className="flex w-full items-center gap-3 text-left"
                  >
                    <div className={`grid size-10 place-items-center rounded-full ${option.color}`}>
                      <option.icon className="size-5 text-white" />
                    </div>
                    <span className="font-medium whitespace-nowrap pr-4">{option.label}</span>
                  </button>
                </Card>
              </motion.div>
            ))}
          </motion.div>
        )}
      </AnimatePresence>

      <Button
        size="lg"
        onClick={() => {
          if (chatOpen) {
            onFocusChat?.();
            return;
          }
          setIsOpen(false);
          onStartTriage("auto");
        }}
        className={`h-14 rounded-full px-4 text-white shadow-2xl shadow-accent/30 transition-all duration-300 dark:shadow-[0_0_26px_rgba(91,77,255,0.36)] ${
          isOpen ? "bg-destructive hover:bg-destructive/90" : chatOpen ? "bg-[#075E54] hover:bg-[#075E54]/90" : "bg-accent hover:bg-accent/90"
        }`}
      >
        {isOpen ? <Plus className="mr-1 size-5 rotate-45" /> : <MessageCircle className="mr-2 size-5" />}
        <span className="text-sm">{chatOpen ? "Chat aberto" : "Chat Auto"}</span>
      </Button>
    </div>
  );
}
