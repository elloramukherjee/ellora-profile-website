import { LinkButton } from "@/components/ui/Button";

export default function NotFound() {
  return (
    <section className="section bg-ivory">
      <div className="container max-w-2xl text-center">
        <p className="font-serif text-8xl text-accent/60">404</p>
        <h1 className="mt-6 text-5xl">This page could not be found.</h1>
        <p className="mt-4 text-muted">The page you are looking for may have moved or no longer exists.</p>
        <div className="mt-10 flex justify-center">
          <LinkButton href="/">Back to home</LinkButton>
        </div>
      </div>
    </section>
  );
}
