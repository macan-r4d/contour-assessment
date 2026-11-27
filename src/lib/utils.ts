import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

/**
 * Merge class names, with later Tailwind utilities winning over earlier ones
 * in the same group — so a `className` prop can override a component's own
 * defaults instead of both ending up in the markup.
 */
export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}
