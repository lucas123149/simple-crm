
import {
  CircleCheckIcon,
  InfoIcon,
  Loader2Icon,
  OctagonXIcon,
  TriangleAlertIcon,
} from "lucide-react"
import { useTheme } from "next-themes"
import { Toaster as Sonner } from "sonner";
import { useIsMobile } from "@/hooks/use-mobile";

const Toaster = ({
  ...props
}) => {
  const { theme = "system" } = useTheme()
  // No celular o topo é do cabeçalho do modal: o aviso sobe de baixo, acima do rodapé de ações.
  const isMobile = useIsMobile()

  return (
    <Sonner
      theme={theme}
      position={isMobile ? "bottom-center" : "top-center"}
      mobileOffset={{ bottom: 88, left: 12, right: 12 }}
      className="toaster group"
      closeButton
      toastOptions={{
        classNames: {
          toast: "!rounded-xl !border-l-4 !shadow-lg",
          success: "!border-l-success",
          error: "!border-l-destructive",
          warning: "!border-l-warning",
          info: "!border-l-info",
          title: "!font-medium",
          actionButton: "!rounded-md !bg-primary !px-3 !font-medium !text-primary-foreground coarse:!min-h-11",
          closeButton: "coarse:!size-8",
        },
      }}
      icons={{
        success: <CircleCheckIcon className="size-4 text-success" />,
        info: <InfoIcon className="size-4 text-info" />,
        warning: <TriangleAlertIcon className="size-4 text-warning" />,
        error: <OctagonXIcon className="size-4 text-destructive" />,
        loading: <Loader2Icon className="size-4 animate-spin" />,
      }}
      style={
        {
          "--normal-bg": "var(--popover)",
          "--normal-text": "var(--popover-foreground)",
          "--normal-border": "var(--border)",
          "--border-radius": "var(--radius)"
        }
      }
      {...props}
    />
  );
}

export { Toaster }
