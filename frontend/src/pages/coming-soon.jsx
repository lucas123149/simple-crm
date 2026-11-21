import { Check } from "lucide-react";
import { m } from "motion/react";
import { Empty, EmptyContent, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from "@/components/ui/empty";
import { Badge } from "@/components/ui/badge";

/** Placeholder de tela que ainda vai ser entregue. */
export function ComingSoon({ icon: Icon, title, description, items = [] }) {
  return (
    <Empty className="w-full max-w-xl flex-none self-center rounded-xl border bg-card">
      <EmptyHeader>
        <m.div
          initial={{ scale: 0.8, opacity: 0 }}
          animate={{ scale: 1, opacity: 1 }}
          transition={{ type: "spring", stiffness: 260, damping: 18 }}
        >
          <EmptyMedia variant="icon" className="size-12 bg-secondary text-secondary-foreground">
            <Icon />
          </EmptyMedia>
        </m.div>
        <Badge variant="secondary">Em breve</Badge>
        <EmptyTitle className="text-xl">{title}</EmptyTitle>
        <EmptyDescription>{description}</EmptyDescription>
      </EmptyHeader>
      {items.length > 0 && (
        <EmptyContent>
          <ul className="flex flex-col gap-2 text-left text-sm text-muted-foreground">
            {items.map((item, index) => (
              <m.li
                key={item}
                className="flex items-start gap-2"
                initial={{ opacity: 0, x: -6 }}
                animate={{ opacity: 1, x: 0 }}
                transition={{ delay: 0.1 + index * 0.06, duration: 0.2 }}
              >
                <Check className="mt-0.5 size-4 shrink-0 text-primary" aria-hidden="true" />
                <span>{item}</span>
              </m.li>
            ))}
          </ul>
        </EmptyContent>
      )}
    </Empty>
  );
}
