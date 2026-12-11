import { Reveal } from "./Reveal";

interface Props {
  eyebrow: string;
  title: React.ReactNode;
  description?: React.ReactNode;
  align?: "left" | "center";
  as?: "h1" | "h2";
  className?: string;
}

export function SectionHeading({ eyebrow, title, description, align = "left", as = "h2", className = "" }: Props) {
  const Tag = as;
  const center = align === "center";
  return (
    <Reveal className={`${center ? "mx-auto text-center" : ""} max-w-3xl ${className}`}>
      <p className={`eyebrow ${center ? "justify-center" : ""}`}>{eyebrow}</p>
      <Tag className="mt-4 text-[2.1rem] leading-[1.08] sm:text-4xl md:text-[2.9rem]">{title}</Tag>
      {description && (
        <p className={`mt-4 max-w-2xl text-base leading-relaxed text-muted ${center ? "mx-auto" : ""}`}>
          {description}
        </p>
      )}
    </Reveal>
  );
}
