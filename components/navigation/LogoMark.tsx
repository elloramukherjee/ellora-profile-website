/**
 * ELLORA logo mark.
 *
 * Meaning:
 *  - The arch: the rock-cut doorways of the Ellora Caves, standing for craftsmanship and
 *    building things that last.
 *  - The "E" inside, made of three bars: the three things Ellora builds, which are websites,
 *    AI solutions and automation.
 *  - The bronze node on the middle bar: intelligence (AI) connecting the layers.
 */
export function LogoMark({
  size = 32,
  className = "",
  color = "currentColor",
  accent = "#B49A72",
}: {
  size?: number;
  className?: string;
  color?: string;
  accent?: string;
}) {
  return (
    <svg
      width={size * 0.8}
      height={size}
      viewBox="0 0 32 40"
      fill="none"
      className={className}
      aria-hidden="true"
    >
      {/* Arch / doorway */}
      <path d="M3 39V16C3 8.82 8.82 3 16 3s13 5.82 13 13v23" stroke={color} strokeWidth="1.8" />
      {/* E: stem + three layers */}
      <path d="M9.5 14.5v20M9.5 14.5h13M9.5 34.5h13M9.5 24.5h7.5" stroke={color} strokeWidth="2" />
      {/* AI node */}
      <circle cx="21.5" cy="24.5" r="2.6" fill={accent} />
    </svg>
  );
}
