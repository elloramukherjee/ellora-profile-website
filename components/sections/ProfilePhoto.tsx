import Image from "next/image";

/**
 * Ellora's real photograph, served unedited from /public/images/profile.jpg (639×639).
 *
 * Shows only the upper half of the photo (head to waist) as a 4:5 portrait.
 * The crop window, in source pixels, is x 272–528 and y 60–380; the image is positioned so only that
 * window is visible. No filters or retouching — just a crop.
 * To adjust: change CROP below (values are source-image pixels).
 */
const SRC = 639;
const CROP = { x: 272, y: 60, w: 256, h: 320 }; // 256:320 = 4:5

export function ProfilePhoto({ priority = false }: { priority?: boolean }) {
  return (
    <figure className="relative mx-auto w-full max-w-[340px]">
      <div className="absolute -bottom-4 -left-4 right-4 top-4 border border-accent/60" aria-hidden />
      <div className="relative aspect-[4/5] overflow-hidden bg-beige shadow-lift">
        <Image
          src="/images/profile.jpg"
          alt="Portrait of Ellora, software developer and AI automation consultant"
          width={SRC}
          height={SRC}
          priority={priority}
          quality={90}
          sizes="(min-width: 640px) 850px, 250vw"
          style={{
            position: "absolute",
            maxWidth: "none",
            width: `${(SRC / CROP.w) * 100}%`,
            height: "auto",
            left: `${(-CROP.x / CROP.w) * 100}%`,
            top: `${(-CROP.y / CROP.h) * 100}%`,
          }}
        />
      </div>
      <figcaption className="absolute -right-2 bottom-6 bg-white px-4 py-3 shadow-soft sm:-right-6">
        <p className="font-serif text-lg leading-none">Ellora</p>
        <p className="mt-1 text-[10px] uppercase tracking-[0.18em] text-muted">Developer · AI Automation</p>
      </figcaption>
    </figure>
  );
}
