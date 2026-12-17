import ProjectsForm from "@/modules/home/components/project-form";
import ProjectList from "@/modules/home/components/project-list";

const Page = () => {
  return (
    <main className="mx-auto flex w-full max-w-5xl flex-col px-4 pb-24 pt-16 sm:px-6 md:pt-24">
      <section className="mx-auto flex w-full max-w-3xl flex-col items-center text-center">
        <div className="mb-5 inline-flex items-center gap-2 rounded-full border border-border bg-card/80 px-3 py-1 text-xs font-medium text-muted-foreground shadow-2xs">
          <span className="size-1.5 rounded-full bg-primary" />
          <span>Next.js 16 · Isolated Cloud Sandboxes</span>
        </div>

        <h1 className="text-3xl font-semibold tracking-tight text-foreground sm:text-4xl md:text-5xl">
          Build Next.js apps from a prompt.
        </h1>

        <p className="mt-3.5 max-w-xl text-sm leading-relaxed text-muted-foreground sm:text-base">
          Describe what you want to ship. LogicK generates modular TypeScript
          code, runs it in an isolated sandbox, and gives you a live preview in
          seconds.
        </p>

        <div className="mt-8 w-full text-left">
          <ProjectsForm />
        </div>
      </section>

      <section className="mt-20 w-full">
        <ProjectList />
      </section>
    </main>
  );
};

export default Page;
