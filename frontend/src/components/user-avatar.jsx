import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";

export function initialsOf(me) {
  const base = (me?.name || me?.username || "?").trim();
  const parts = base.split(/\s+/);
  return (parts.length > 1 ? parts[0][0] + parts[parts.length - 1][0] : base.slice(0, 2)).toUpperCase();
}

export function UserAvatar({ me, className }) {
  return (
    <Avatar className={className}>
      {me?.avatar && <AvatarImage src={me.avatar} alt="" />}
      <AvatarFallback className="bg-secondary font-medium text-secondary-foreground">{initialsOf(me)}</AvatarFallback>
    </Avatar>
  );
}
