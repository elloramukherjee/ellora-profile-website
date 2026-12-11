import Link from "next/link";
import { forwardRef } from "react";

type Variant = "primary" | "outline" | "ghost" | "light";
type Size = "md" | "lg" | "sm";

const base =
  "group inline-flex items-center justify-center gap-3 whitespace-nowrap font-sans text-[12px] font-medium uppercase tracking-[0.12em] sm:text-[13px] sm:tracking-[0.14em] transition-all duration-300 disabled:cursor-not-allowed disabled:opacity-60";

const variants: Record<Variant, string> = {
  primary: "bg-ink text-white hover:bg-accent-dark",
  outline: "border border-ink/80 text-ink hover:bg-ink hover:text-white",
  ghost: "text-ink underline-offset-8 hover:text-accent-dark",
  light: "bg-white text-ink hover:bg-beige",
};
const sizes: Record<Size, string> = {
  sm: "h-10 px-5",
  md: "h-12 px-7",
  lg: "h-14 px-5 sm:px-9",
};

export function buttonClasses(variant: Variant = "primary", size: Size = "md", className = "") {
  return `${base} ${variants[variant]} ${variant === "ghost" ? "px-0" : sizes[size]} ${className}`;
}

type ButtonProps = React.ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant; size?: Size };

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(function Button(
  { variant = "primary", size = "md", className = "", type = "button", ...props },
  ref,
) {
  return <button ref={ref} type={type} className={buttonClasses(variant, size, className)} {...props} />;
});

type LinkButtonProps = React.ComponentProps<typeof Link> & { variant?: Variant; size?: Size };

export function LinkButton({ variant = "primary", size = "md", className = "", ...props }: LinkButtonProps) {
  return <Link className={buttonClasses(variant, size, className)} {...props} />;
}
