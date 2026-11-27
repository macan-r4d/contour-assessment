"use client";

import { Laptop, Moon, Sun } from "lucide-react";
import { useTheme } from "next-themes";
import { useSyncExternalStore } from "react";

import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";

const OPTIONS = [
  { value: "light", label: "Light", Icon: Sun },
  { value: "dark", label: "Dark", Icon: Moon },
  { value: "system", label: "System", Icon: Laptop },
] as const;

const subscribe = () => () => {};

/**
 * True once hydrated, false while rendering on the server.
 *
 * The chosen theme is only knowable in the browser, so the switcher cannot
 * render its current state during SSR without a hydration mismatch. The usual
 * fix is `useState(false)` plus a `setState` in an effect, which React's newer
 * lint rules rightly flag as a cascading render — `useSyncExternalStore` gives
 * the same answer from its two snapshot functions, with no extra render pass.
 */
function useHasMounted(): boolean {
  return useSyncExternalStore(
    subscribe,
    () => true,
    () => false,
  );
}

export function ThemeSwitcher() {
  const hasMounted = useHasMounted();
  const { theme, setTheme } = useTheme();

  const current =
    OPTIONS.find((option) => option.value === theme) ?? OPTIONS[2];
  const Icon = current.Icon;

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          variant="ghost"
          size="icon"
          aria-label="Change theme"
          // Nothing to choose from until the stored preference is readable.
          disabled={!hasMounted}
        >
          <Icon className="size-4 text-muted-foreground" aria-hidden />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        <DropdownMenuRadioGroup value={theme} onValueChange={setTheme}>
          {OPTIONS.map(({ value, label, Icon: OptionIcon }) => (
            <DropdownMenuRadioItem
              key={value}
              value={value}
              className="gap-2"
            >
              <OptionIcon className="size-4 text-muted-foreground" aria-hidden />
              {label}
            </DropdownMenuRadioItem>
          ))}
        </DropdownMenuRadioGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
